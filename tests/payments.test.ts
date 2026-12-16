import { readFile } from 'node:fs/promises';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { createNovacClient, ProviderError, type Buyer, type PaymentProvider, type Verification } from '../lib/novac';
import { buyerHash, createPaymentService, newBuyerToken, parseCheckoutBody, PaymentFault } from '../lib/payments';
import { createStore, type Database } from '../lib/store';

const fixture = new PGlite();
const db: Database = {
  rows: async (query, params) => (await fixture.query(query, params)).rows as never[],
  transaction: run => fixture.transaction(tx => run({
    rows: async (query, params) => (await tx.query(query, params)).rows as never[],
  })),
};
const store = createStore(db);
const buyer: Buyer = { firstName: 'Demo', lastName: 'Passenger', email: 'demo@example.test' };
const origin = 'http://localhost:3000';
async function migrate(file: string) {
  await fixture.exec(await readFile(new URL('../db/' + file, import.meta.url), 'utf8'));
}
before(async () => migrate('001_init.sql'));
after(async () => fixture.close());

function demoProvider() {
  const captured: Parameters<PaymentProvider['checkout']>[0][] = [];
  let calls = 0;
  let changes: Partial<Verification> = {};
  const provider: PaymentProvider = {
    async checkout(input) {
      captured.push(input);
      return 'https://checkout.novacpayment.com/pay/fixture';
    },
    async verify(reference) {
      calls++;
      return { status: 'successful', reference, fareMinor: 20000, currency: 'NGN', domain: 'test', ...changes };
    },
  };
  return { provider, captured, calls: () => calls, set: (value: Partial<Verification>) => { changes = value; } };
}


test('the upgrade keeps legacy QR tickets usable and only adds codes to verified tickets', async () => {
  const service = createPaymentService(store, demoProvider().provider, origin);
  const token = newBuyerToken();
  const legacy = await service.start('demo-shuttle', buyer, token);
  const verified = await service.verify(legacy.reference, token);
  assert.ok(verified.ticket);
  assert.equal(verified.ticket.boardingCode, null);
  assert.deepEqual(await store.redeem('K7M4RX'), { status: 'unavailable' });
  const redeemedLegacy = await service.start('demo-shuttle', buyer, token);
  const alreadyPaid = await service.verify(redeemedLegacy.reference, token);
  assert.equal((await store.redeem(alreadyPaid.ticket!.id)).status, 'accepted');

  await migrate('002_boarding_codes.sql');
  await migrate('002_boarding_codes.sql');
  const [first, second] = await Promise.all([service.verify(legacy.reference, token), service.verify(legacy.reference, token)]);
  assert.equal(first.ticket?.id, verified.ticket.id);
  assert.match(first.ticket?.boardingCode ?? '', /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
  assert.equal(first.ticket?.boardingCode, second.ticket?.boardingCode);
  assert.equal((await service.verify(redeemedLegacy.reference, token)).ticket?.boardingCode, null);
});

test('SQL seed and checkout record the canonical fare, not the browser price', async () => {
  const fake = demoProvider();
  const service = createPaymentService(store, fake.provider, origin);
  const { routeId, buyer: cleanBuyer } = parseCheckoutBody({ routeId: 'demo-shuttle', buyer, fareMinor: 1 });
  const order = await service.start(routeId, cleanBuyer, newBuyerToken());
  const [route] = await store.routes();
  assert.equal(route.isDemo, true);
  assert.equal(order.fareMinor, route.fareMinor);
  assert.equal(fake.captured[0].fareMinor, 20000);
  assert.equal(fake.captured[0].returnUrl, origin + '/payment/return');
  assert.match(order.reference, /^tp[a-f0-9]{32}$/);
  assert.equal((await fixture.query<{n: number}>('select count(*)::int as n from tally_pay.tickets where payment_reference = $1', [order.reference])).rows[0].n, 0);
});

test('same-browser verification issues one ticket, including concurrent retries', async () => {
  const fake = demoProvider();
  const service = createPaymentService(store, fake.provider, origin);
  const token = newBuyerToken();
  const { reference } = await service.start('demo-shuttle', buyer, token);
  await assert.rejects(service.verify(reference, newBuyerToken()), { status: 404 });
  assert.equal(fake.calls(), 0);
  const [first, second] = await Promise.all([service.verify(reference, token), service.verify(reference, token)]);
  assert.equal(first.status, 'verified');
  assert.equal(second.status, 'verified');
  assert.equal(first.ticket?.id, second.ticket?.id);
  assert.match(first.ticket?.boardingCode ?? '', /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
  assert.equal(first.ticket?.boardingCode, second.ticket?.boardingCode);
  assert.ok(first.ticket && new Date(first.ticket.expiresAt).getTime() > Date.now());
  const count = (await fixture.query<{n: number}>('select count(*)::int as n from tally_pay.tickets where payment_reference = $1', [reference])).rows[0].n;
  assert.equal(count, 1);
  const retries = fake.calls();
  assert.equal((await service.verify(reference, token)).ticket?.id, first.ticket.id);
  assert.equal(fake.calls(), retries);
});

test('pending and failed payments do not issue tickets; a later verified payment can pass', async () => {
  const fake = demoProvider();
  const service = createPaymentService(store, fake.provider, origin);
  const token = newBuyerToken();
  const { reference } = await service.start('demo-shuttle', buyer, token);
  for (const [providerStatus, planned] of [['verification_pending','pending'], ['failed','failed']]) {
    fake.set({status: providerStatus});
    assert.deepEqual(await service.verify(reference, token), {status: planned});
  }
  fake.set({status: 'successful'});
  assert.equal((await service.verify(reference, token)).status, 'verified');
});

test('reference, amount, currency and test mode must all match before issuance', async () => {
  const fake = demoProvider();
  const service = createPaymentService(store, fake.provider, origin);
  const token = newBuyerToken();
  const { reference } = await service.start('demo-shuttle', buyer, token);
  for (const mismatch of [{ reference: 'unrelated-reference' }, { fareMinor: 19999 }, { currency: 'USD' }, { domain: 'live' }]) {
    fake.set(mismatch);
    await assert.rejects(service.verify(reference, token), { status: 409 });
  }
  const count = (await fixture.query<{n: number}>('select count(*)::int as n from tally_pay.tickets where payment_reference = $1', [reference])).rows[0].n;
  assert.equal(count, 0);
});

test('reject incomplete buyer and unavailable route before contacting the provider', async () => {
  assert.throws(() => parseCheckoutBody({ routeId: 'demo-shuttle', buyer: {} }), PaymentFault);
  const fake = demoProvider();
  const service = createPaymentService(store, fake.provider, origin);
  await assert.rejects(service.start('missing-route', buyer, newBuyerToken()), { status: 404 });
  assert.equal(fake.captured.length, 0);
});

test('Novac adapter sends documented requests and uses requested amount instead of charged amount', async () => {
  const seen: Array<{ url: string; init?: RequestInit }> = [];
  const reference = 'tp' + '0'.repeat(32);
  const send: typeof fetch = async (url, init) => {
    seen.push({ url: String(url), init });
    return Response.json({status:true,data: init?.method === 'POST' ? {
      transactionReference: reference, paymentRedirectUrl: 'https://checkout.novacpayment.com/pay/fixture',
    } : {
      transactionReference: reference, status: 'successful', amount: '200.00', chargedAmount: '205.25',
      domain: 'test', currency: 'NGN',
    }});
  };
  const client = createNovacClient({ publicKey: 'nc_testpk_fixture', secretKey: 'nc_testsk_fixture' }, send);
  assert.match(await client.checkout({ buyer, reference, fareMinor: 20000, currency: 'NGN', returnUrl: origin + '/payment/return' }), /^https:\/\/checkout\.novacpayment\.com\//);
  assert.equal(JSON.parse(String(seen[0].init?.body)).amount, 200);
  assert.equal(new Headers(seen[0].init?.headers).get('authorization'), 'nc_testpk_fixture');
  assert.equal(seen[0].url, 'https://api.novacpayment.com/api/v1/initiate');
  assert.equal((await client.verify(reference)).fareMinor, 20000);
  assert.equal(new Headers(seen[1].init?.headers).get('authorization'), 'nc_testsk_fixture');
  assert.equal(seen[1].url, `https://api.novacpayment.com/api/v1/checkout/${reference}/verify`);
  assert.throws(() => createNovacClient({ publicKey: 'nc_livepk_fixture', secretKey: 'nc_livesk_fixture' }, send), ProviderError);
});

test('a provider availability failure does not issue a ticket', async () => {
  const fake = demoProvider();
  const service = createPaymentService(store, {...fake.provider, verify: async () => { throw new ProviderError(); }}, origin);
  const token = newBuyerToken();
  const { reference } = await service.start('demo-shuttle', buyer, token);
  await assert.rejects(service.verify(reference, token), ProviderError);
  const count = (await fixture.query<{n: number}>('select count(*)::int as n from tally_pay.tickets where payment_reference = $1', [reference])).rows[0].n;
  assert.equal(count, 0);
});

test('exactly one scan admits a passenger, even when two drivers scan together', async () => {
  const fake = demoProvider();
  const service = createPaymentService(store, fake.provider, origin);
  const token = newBuyerToken();
  const { reference } = await service.start('demo-shuttle', buyer, token);
  const paid = await service.verify(reference, token);
  assert.ok(paid.ticket?.boardingCode);
  const firstTwo = await Promise.all([store.redeem(paid.ticket.id), store.redeem(paid.ticket.boardingCode)]);
  assert.deepEqual(firstTwo.map(result => result.status).sort(), ['accepted', 'used']);
  assert.deepEqual(firstTwo.find(result => result.status === 'accepted'),
    { status: 'accepted', origin: 'Demo Stop A', destination: 'Demo Stop B' });
  assert.deepEqual(await store.redeem(paid.ticket.id), { status: 'used' });
  assert.ok((await service.verify(reference, token)).ticket?.redeemedAt);
});

test('public short codes require their own checkout and do not use the operator miss counter', async () => {
  const service = createPaymentService(store, demoProvider().provider, origin);
  const token = newBuyerToken();
  const { reference } = await service.start('demo-shuttle', buyer, token);
  const { ticket } = await service.verify(reference, token);
  assert.ok(ticket?.boardingCode);
  const subject = { buyerHash: buyerHash(token) };
  const wrongSubject = { buyerHash: buyerHash(newBuyerToken()) };
  const before = (await fixture.query<{ misses: number }>(
    'SELECT misses FROM tally_pay.boarding_code_guard WHERE singleton')).rows[0].misses;
  assert.deepEqual(await store.redeem(ticket.boardingCode, wrongSubject), { status: 'invalid' });
  assert.equal((await fixture.query<{ misses: number }>(
    'SELECT misses FROM tally_pay.boarding_code_guard WHERE singleton')).rows[0].misses, before);
  const results = await Promise.all([store.redeem(ticket.boardingCode, subject), store.redeem(ticket.id)]);
  assert.deepEqual(results.map(result => result.status).sort(), ['accepted', 'used']);
  assert.deepEqual(await store.redeem(ticket.boardingCode, subject), { status: 'used' });
  assert.deepEqual(await store.redeem(ticket.boardingCode, wrongSubject), { status: 'invalid' });
});

test('expired, unknown, and unverified tickets cannot board', async () => {
  const fake = demoProvider();
  const service = createPaymentService(store, fake.provider, origin);
  const token = newBuyerToken();
  const { reference } = await service.start('demo-shuttle', buyer, token);
  const expired = '00000000-0000-4000-8000-000000000001';
  await fixture.query(`INSERT INTO tally_pay.tickets (id, payment_reference, issued_at, expires_at)
    VALUES ($1, $2, now() - interval '2 hours', now() - interval '1 hour')`, [expired, reference]);
  assert.deepEqual(await store.redeem(expired), { status: 'invalid' });
  assert.deepEqual(await store.redeem('00000000-0000-4000-8000-000000000002'), { status: 'invalid' });
  await fixture.query("UPDATE tally_pay.payment_attempts SET status = 'verified', verified_at = now() WHERE reference = $1", [reference]);
  assert.deepEqual(await store.redeem(expired), { status: 'expired' });
  assert.equal((await fixture.query<{ redeemed_at: Date | null }>(
    'SELECT redeemed_at FROM tally_pay.tickets WHERE id = $1', [expired])).rows[0].redeemed_at, null);
});

test('code redemption is single-use and the shared miss limit leaves QR available', async () => {
  const service = createPaymentService(store, demoProvider().provider, origin);
  const token = newBuyerToken();
  const first = await service.start('demo-shuttle', buyer, token);
  const { ticket } = await service.verify(first.reference, token);
  assert.ok(ticket?.boardingCode);
  await assert.rejects(fixture.query('UPDATE tally_pay.boarding_codes SET code = $1 WHERE ticket_id <> $2', [ticket.boardingCode, ticket.id]), { code: '23505' });
  assert.equal((await store.redeem(ticket.boardingCode)).status, 'accepted');
  assert.equal((await store.redeem(ticket.id)).status, 'used');

  const second = await service.start('demo-shuttle', buyer, token);
  const { ticket: qrTicket } = await service.verify(second.reference, token);
  assert.ok(qrTicket?.boardingCode);
  assert.notEqual(qrTicket.boardingCode, ticket.boardingCode);
  await fixture.query("UPDATE tally_pay.boarding_code_guard SET misses = 0, window_started_at = clock_timestamp()");
  const existingCodes = (await fixture.query<{ code: string }>('SELECT code FROM tally_pay.boarding_codes')).rows;
  const unheard = ['222222', '333333', '444444', '555555', '666666', '777777', '888888', '999999', 'AAAAAA', 'BBBBBB']
    .filter(code => !existingCodes.some(row => row.code === code));
  const attempts = await Promise.all(Array.from({ length: 9 }, () => store.redeem(unheard[0])));
  assert.equal(attempts.filter(result => result.status === 'invalid').length, 8);
  assert.equal(attempts.filter(result => result.status === 'throttled').length, 1);
  assert.equal((await store.redeem(qrTicket.boardingCode)).status, 'throttled');
  assert.equal((await store.redeem(qrTicket.id)).status, 'accepted');
  await fixture.query("UPDATE tally_pay.boarding_code_guard SET window_started_at = clock_timestamp() - interval '2 minutes'");
  assert.equal((await store.redeem(qrTicket.boardingCode)).status, 'used');
});

test('all twelve OAU routes use the listed fares, and the sample becomes checkout-inactive', async () => {
  const token = newBuyerToken();
  const legacyProvider = demoProvider();
  const legacyService = createPaymentService(store, legacyProvider.provider, origin);
  const legacy = await legacyService.start('demo-shuttle', buyer, token);
  await migrate('003_oau_routes.sql');
  await migrate('003_oau_routes.sql');

  const expected = [
    ['SUB', 'Central Academics Area', 100],
    ['SUB', 'Market', 100],
    ['SUB', 'DSA / Ajose / Faculty of Agric', 100],
    ['Hall', 'Int’l School / PG College / ICT', 200],
    ['SUB', 'Spider Building', 200],
    ['SUB', 'Ojaja', 200],
    ['Hall', 'Religious Grounds', 300],
    ['Market', 'Tonkere Gate', 300],
    ['Road 1 Gate', 'Religious Grounds', 300],
    ['SUB', 'Road 7 Gate', 300],
    ['Road 1 Gate', 'Road 7 Gate', 400],
    ['Market', 'Road 7 Gate', 400],
  ] as const;
  const routes = await store.routes();
  assert.equal(routes.length, expected.length);
  assert.ok(routes.every(route => !route.isDemo));
  assert.equal(new Set(routes.map(route => route.id)).size, expected.length);

  const byReference = new Map<string, number>();
  const seenAmounts: number[] = [];
  const mock: typeof fetch = async (input, init) => {
    if (init?.method === 'POST') {
      const body = JSON.parse(String(init.body));
      assert.equal(body.currency, 'NGN');
      seenAmounts.push(body.amount);
      byReference.set(body.transactionReference, body.amount);
      return Response.json({ status: true, data: { transactionReference: body.transactionReference,
        paymentRedirectUrl: 'https://checkout.novacpayment.com/pay/fixture' } });
    }
    const reference = String(input).split('/').at(-2)!;
    return Response.json({ status: true, data: { transactionReference: reference, status: 'successful',
      amount: String(byReference.get(reference)), domain: 'test', currency: 'NGN' } });
  };
  const service = createPaymentService(store, createNovacClient({
    publicKey: 'nc_testpk_fixture', secretKey: 'nc_testsk_fixture',
  }, mock), origin);
  for (const [from, to, naira] of expected) {
    const route = routes.find(route => route.origin === from && route.destination === to);
    assert.ok(route, from + ' → ' + to);
    const parsed = parseCheckoutBody({ routeId: route.id, buyer, fareMinor: 1 });
    const order = await service.start(parsed.routeId, parsed.buyer, token);
    assert.equal(order.fareMinor, naira * 100);
    assert.equal(seenAmounts.at(-1), naira);
    const result = await service.verify(order.reference, token);
    assert.equal(result.ticket?.fareMinor, naira * 100);
    assert.equal(result.ticket?.origin, from);
    assert.equal(result.ticket?.destination, to);
  }
  await assert.rejects(service.start('demo-shuttle', buyer, token), { status: 404 });
  await assert.rejects(service.start('oau-tonkere-gate-market', buyer, token), { status: 404 });
  assert.equal(seenAmounts.length, 12);
  const old = await legacyService.verify(legacy.reference, token);
  assert.equal(old.ticket?.origin, 'Demo Stop A');
  assert.equal((await store.redeem(old.ticket!.id)).status, 'accepted');
});

test('confirmed stops are independent, every route reverses at the same fare, and old grouped tickets survive', async () => {
  await migrate('003_oau_routes.sql');
  const fake = demoProvider();
  const service = createPaymentService(store, fake.provider, origin);
  const token = newBuyerToken();
  const grouped = await service.start('oau-hall-international-school-pg-college-ict', buyer, token);

  for (let i = 0; i < 2; i++) await migrate('004_bidirectional_oau_routes.sql');
  const routes = await store.routes();
  assert.equal(routes.length, 32);
  assert.equal(routes.filter(route => route.id.endsWith('-return')).length, 16);
  assert.ok(routes.every(route => !route.isDemo && !route.destination.includes('/') && !route.origin.includes('/')));
  for (const route of routes.filter(route => !route.id.endsWith('-return'))) {
    assert.deepEqual(await store.route(route.id + '-return'), {
      ...route, id: route.id + '-return', origin: route.destination, destination: route.origin,
    });
  }

  for (const [id, label, fareMinor] of [
    ['oau-sub-dsa', 'DSA', 10000], ['oau-sub-ajose', 'Ajose', 10000],
    ['oau-sub-faculty-of-agric', 'Faculty of Agric', 10000], ['oau-hall-ict', 'ICT', 20000],
    ['oau-hall-pg-college', 'PG College', 20000], ['oau-hall-international-school', 'Int’l School', 20000],
  ] as const) {
    assert.equal((await store.route(id))?.destination, label);
    const order = await service.start(id + '-return', buyer, token);
    assert.equal(order.fareMinor, fareMinor);
    assert.equal(fake.captured.at(-1)?.fareMinor, fareMinor);
  }

  await assert.rejects(service.start('oau-hall-international-school-pg-college-ict', buyer, token), { status: 404 });
  await assert.rejects(service.start('oau-sub-dsa-ajose-faculty-of-agric', buyer, token), { status: 404 });
  await assert.rejects(service.start('demo-shuttle', buyer, token), { status: 404 });
  const old = await service.verify(grouped.reference, token);
  assert.equal(old.ticket?.destination, 'Int’l School / PG College / ICT');
  assert.deepEqual(await store.redeem(old.ticket!.id), {
    status: 'accepted', origin: 'Hall', destination: 'Int’l School / PG College / ICT',
  });
});


test('an announced destination without a fare cannot start checkout', async () => {
  const fake = demoProvider();
  const service = createPaymentService(store, fake.provider, origin);
  assert.equal((await store.routes()).some(route => route.origin === 'SUB' && route.destination === 'Road 1 Gate'), false);
  await assert.rejects(service.start('oau-sub-road-1-gate', buyer, newBuyerToken()), { status: 404 });
  assert.equal(fake.captured.length, 0);
});


test('all confirmed fares unlock exactly the listed directions at the server price', async () => {
  const expected = [
    ['Hall', 'Market', 100],
    ['Hall', 'SUB', 100],
    ['ICT', 'Market', 300],
    ['ICT', 'Road 7 Gate', 200],
    ['ICT', 'SUB', 100],
    ['Int’l School', 'ICT', 100],
    ['Int’l School', 'Road 7 Gate', 200],
    ['Int’l School', 'SUB', 200],
    ['Market', 'Hall', 100],
    ['Market', 'ICT', 300],
    ['Market', 'Road 1 Gate', 300],
    ['Ojaja', 'Hall', 200],
    ['PG College', 'Market', 300],
    ['PG College', 'Road 7 Gate', 200],
    ['PG College', 'SUB', 100],
    ['Religious Grounds', 'Market', 200],
    ['Religious Grounds', 'Ojaja', 200],
    ['Road 1 Gate', 'Market', 300],
    ['Road 1 Gate', 'SUB', 200],
    ['Road 7 Gate', 'ICT', 200],
    ['Road 7 Gate', 'Int’l School', 200],
    ['SUB', 'Road 1 Gate', 200],
  ] as const;
  const original = await store.routes();
  for (let i = 0; i < 2; i++) await migrate('005_confirmed_oau_fares.sql');
  const routes = await store.routes();
  assert.equal(routes.length, 54);
  for (const route of original) assert.deepEqual(await store.route(route.id), route);

  const fake = demoProvider();
  const service = createPaymentService(store, fake.provider, origin);
  for (const [from, to, naira] of expected) {
    const [route, duplicate] = routes.filter(item => item.origin === from && item.destination === to);
    assert.ok(route, from + ' → ' + to);
    assert.ok(!duplicate, from + ' → ' + to + ' is unique');
    const order = await service.start(route.id, buyer, newBuyerToken());
    assert.equal(order.fareMinor, naira * 100);
    assert.equal(fake.captured.at(-1)?.fareMinor, naira * 100);
  }
  assert.equal(routes.some(route => route.origin === 'ICT' && route.destination === 'Int’l School'), false);
});
