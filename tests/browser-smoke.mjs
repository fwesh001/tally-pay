// Drives the built app with an isolated database and a fake Novac provider. No credentials required.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { chromium } from 'playwright';
import jsQR from 'jsqr';

async function availablePort() {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

const db = await PGlite.create();
const dbPort = await availablePort();
const webPort = await availablePort();
const socket = new PGLiteSocketServer({ db, port: dbPort, host: '127.0.0.1' });
const origin = 'http://127.0.0.1:' + webPort;
const driverKey = randomBytes(32).toString('hex');
let next, browser;
try {
  for (const migration of ['001_init.sql', '002_boarding_codes.sql', '003_oau_routes.sql', '004_bidirectional_oau_routes.sql', '005_confirmed_oau_fares.sql']) {
    await db.exec(await readFile(new URL('../db/' + migration, import.meta.url), 'utf8'));
  }
  await socket.start();
  next = spawn(process.execPath, [
    '--import', fileURLToPath(new URL('mock-novac.mjs', import.meta.url)),
    fileURLToPath(new URL('../node_modules/next/dist/bin/next', import.meta.url)),
    'start', '-H', '127.0.0.1', '-p', String(webPort),
  ], { stdio: 'inherit', env: { ...process.env, NODE_OPTIONS: '', NEXT_TELEMETRY_DISABLED: '1',
    TALLY_APP_ORIGIN: origin, DATABASE_URL: 'postgres://fixture:fixture@127.0.0.1:' + dbPort + '/postgres',
    NOVAC_TEST_PUBLIC_KEY: 'nc_testpk_fixture', NOVAC_TEST_SECRET_KEY: 'nc_testsk_fixture', TALLY_DRIVER_KEY: driverKey,
  } });
  for (let i = 0; ; i++) {
    if (await fetch(origin).then(res => res.ok).catch(() => false)) break;
    assert.ok(i < 80 && next.exitCode === null, 'Built Next.js app did not start. Run npm run build first.');
    await sleep(250);
  }

  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'],
  });
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });
  await desktop.goto(origin);
  await desktop.getByRole('heading', { name: 'Your ride. Your ticket.' }).waitFor();
  assert.equal(await desktop.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  const faq = desktop.getByRole('region', { name: 'Before you board.' });
  const desktopFaqLink = desktop.getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'FAQ', exact: true });
  await desktopFaqLink.click();
  await desktop.waitForURL('**/#faq');
  assert.equal(await faq.locator('details').count(), 6);
  await faq.getByText('You’ll see the fare after choosing a route, before you pay.').waitFor();
  assert.equal(await faq.locator('details[open]').count(), 1);
  const pendingQuestion = faq.locator('summary').filter({ hasText: 'My payment is pending.' });
  await pendingQuestion.press('Enter');
  await faq.getByText('No. Tap “Check again” to check the same payment.').waitFor();
  assert.equal(await faq.locator('details[open]').count(), 1);
  await pendingQuestion.press('Space');
  assert.equal(await faq.locator('details[open]').count(), 0);
  await desktop.evaluate(() => window.scrollTo(0, 0));

  async function expectRoad(page, fraction) {
    await page.waitForFunction(fraction => {
      const progress = document.querySelector('.landing-scrollbar')?.getAttribute('aria-valuenow');
      return progress !== null && progress !== undefined && Math.abs(Number(progress) / 100 - fraction) <= .02;
    }, fraction);
  }
  async function scrollRoad(page, fraction) {
    await page.evaluate(fraction => window.scrollTo(0,
      (document.scrollingElement.scrollHeight - innerHeight) * fraction), fraction);
    await expectRoad(page, fraction);
  }
  async function expectStickyHeader(page) {
    assert.ok(await page.evaluate(() => scrollY > 0));
    assert.equal((await page.getByRole('banner').boundingBox()).y, 0);
  }
  const desktopBar = desktop.getByRole('scrollbar', { name: 'Page scroll' });
  await desktopBar.waitFor();
  const artwork = desktop.locator('[data-shuttle-art="campus-bus"]');
  assert.equal(await artwork.locator('circle').count(), 2);
  await desktopBar.focus();
  assert.equal(await desktopBar.evaluate(el => getComputedStyle(el).outlineStyle), 'none');
  assert.equal(await desktop.locator('.route-shuttle').evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
  const region = await desktopBar.boundingBox();
  await desktop.mouse.click(region.x + region.width / 2, region.y + region.height / 2);
  await expectRoad(desktop, .5);
  assert.equal(await desktop.locator('.route-shuttle').evaluate(el => getComputedStyle(el).outlineStyle), 'none');
  assert.equal(await desktop.evaluate(() => getComputedStyle(document.documentElement).scrollbarWidth), 'none');
  await scrollRoad(desktop, 1);
  await expectStickyHeader(desktop);
  assert.equal(await desktop.locator('.route-trace').getAttribute('stroke-dashoffset'), '0');
  await scrollRoad(desktop, .4);
  await scrollRoad(desktop, 0);
  assert.equal(await desktop.locator('.route-trace').getAttribute('stroke-dashoffset'), '1');
  const desktopRail = await desktopBar.boundingBox();
  const road = desktop.locator('.landing-route');
  assert.equal(await road.locator('.route-bed').getAttribute('d'), 'M24 28V332');
  const fade = await road.evaluate(el => getComputedStyle(el).maskImage);
  assert.match(fade, /rgba\(0, 0, 0, 0\) 8%/);
  assert.match(fade, /rgba\(0, 0, 0, 0\) 92%/);
  const marker = await desktop.locator('.route-shuttle').boundingBox();
  assert.equal(await artwork.evaluate(el => getComputedStyle(el.closest('.route-shuttle')).maskImage), 'none');
  await desktop.mouse.move(marker.x + marker.width / 2, marker.y + marker.height / 2);
  await desktop.mouse.down();
  await desktop.mouse.move(desktopRail.x - 30, desktopRail.y + desktopRail.height / 2, { steps: 8 });
  await desktop.mouse.up();
  await expectRoad(desktop, .5);
  assert.equal((await desktop.locator('.route-shuttle').boundingBox()).x, marker.x);
  await desktopBar.press('Home');
  await expectRoad(desktop, 0);
  await desktopBar.press('End');
  await expectRoad(desktop, 1);
  await desktopBar.press('PageUp');
  await desktop.waitForFunction(() => window.scrollY < document.scrollingElement.scrollHeight - innerHeight);
  const beforeArrow = await desktop.evaluate(() => window.scrollY);
  await desktopBar.press('ArrowDown');
  await desktop.waitForFunction(before => window.scrollY > before, beforeArrow);
  await desktopBar.press('Home');
  await desktop.mouse.move(240, 300);
  await desktop.mouse.wheel(0, 140);
  await desktop.waitForFunction(() => window.scrollY > 0);
  await desktop.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await desktop.locator('.route-trace').isVisible(), false);
  await desktopBar.press('End');
  await expectRoad(desktop, 1);
  await desktop.emulateMedia({ reducedMotion: 'no-preference', forcedColors: 'active' });
  assert.equal(await desktopBar.isVisible(), false);
  assert.equal(await desktop.evaluate(() => getComputedStyle(document.documentElement).scrollbarWidth), 'auto');
  await desktop.emulateMedia({ forcedColors: 'none' });
  await scrollRoad(desktop, 0);
  const palette = () => {
    const style = getComputedStyle(document.documentElement);
    return [style.colorScheme, style.backgroundColor, style.color];
  };
  assert.deepEqual(await desktop.evaluate(palette), ['light', 'rgb(248, 245, 232)', 'rgb(21, 37, 29)']);
  await desktop.emulateMedia({ colorScheme: 'dark' });
  assert.deepEqual(await desktop.evaluate(palette), ['dark', 'rgb(16, 27, 22)', 'rgb(238, 245, 237)']);
  await desktop.emulateMedia({ colorScheme: 'light' });
  assert.equal((await desktop.evaluate(palette))[0], 'light');
  const themeSwitch = desktop.getByRole('switch', { name: 'Dark mode' });
  await themeSwitch.click();
  await desktop.locator('html[data-theme="dark"]').waitFor({ state: 'attached' });
  assert.equal((await desktop.evaluate(palette))[0], 'dark');
  await desktop.reload();
  await desktop.locator('html[data-theme="dark"]').waitFor({ state: 'attached' });
  await desktop.getByRole('switch', { name: 'Dark mode', checked: true }).waitFor();
  assert.equal(await desktop.getByRole('button', { name: 'Use system theme' }).count(), 0);
  await desktop.getByRole('switch', { name: 'Dark mode', checked: true }).click();
  await desktop.locator('html[data-theme="light"]').waitFor({ state: 'attached' });
  assert.equal((await desktop.evaluate(palette))[0], 'light');
  if (process.env.TALLY_SCREENSHOT_PATH) await desktop.screenshot({ path: process.env.TALLY_SCREENSHOT_PATH, fullPage: true });
  await desktop.close();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: 'dark' });
  await context.route(/^https?:\/\//, async route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (url.origin === 'https://checkout.novacpayment.com' && url.pathname === '/pay/fixture') {
      return route.fulfill({ status: 302, headers: { location: origin + '/payment/return' + url.search } });
    }
    await route.abort('blockedbyclient');
  });

  const oldCheckout = await fetch(origin + '/rider', { redirect: 'manual' });
  assert.equal(oldCheckout.status, 308);
  assert.equal(oldCheckout.headers.get('location'), '/passenger');

  const { routes, pendingDestinations } = await (await fetch(origin + '/api/routes')).json();
  assert.equal(routes.length, 54);
  assert.equal(pendingDestinations.length, 0);
  const expectedStops = {
    "Hall": ["ICT","Int’l School","PG College","Religious Grounds","Market","SUB"],
    "ICT": ["Hall","SUB","Road 7 Gate","Market"],
    "Int’l School": ["Road 7 Gate","Hall","SUB","ICT"],
    "Market": ["Road 7 Gate","SUB","Tonkere Gate","Road 1 Gate","ICT","Hall"],
    "Ojaja": ["SUB","Hall"],
    "PG College": ["Road 7 Gate","Hall","SUB","Market"],
    "Religious Grounds": ["Hall","Road 1 Gate","Market","Ojaja"],
    "Road 1 Gate": ["Religious Grounds","Road 7 Gate","SUB","Market"],
    "Road 7 Gate": ["Market","Road 1 Gate","SUB","ICT","Int’l School"],
    "SUB": ["Road 1 Gate","Central Academics Area","Market","DSA","Ajose","Faculty of Agric","Spider Building","Ojaja","Road 7 Gate"],
  };
  for (const [from, expected] of Object.entries(expectedStops)) {
    const offered = [...routes, ...pendingDestinations]
      .filter(route => route.origin === from).map(route => route.destination);
    assert.deepEqual(offered.sort(), expected.sort(), from);
  }

  const routeCheck = await context.newPage();
  for (const [status, fixture, label] of [[200, { routes: [] }, 'No rides available'],
    [503, { error: 'Unavailable' }, 'Couldn’t load rides']]) {
    const routeUrl = origin + '/api/routes';
    await routeCheck.route(routeUrl, route => route.fulfill({ status, json: fixture }));
    await routeCheck.goto(origin + '/passenger');
    await routeCheck.getByText(label, { exact: false }).waitFor({ timeout: 5000 });
    assert.equal(await routeCheck.getByRole('button', { name: /^From / }).isEnabled(), false);
    assert.equal(await routeCheck.getByRole('button', { name: 'Continue to checkout' }).isEnabled(), false);
    await routeCheck.unroute(routeUrl);
  }
  await routeCheck.close();

  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  const passenger = await context.newPage();
  await passenger.goto(origin);
  await passenger.getByRole('heading', { name: 'Your ride. Your ticket.' }).waitFor();
  assert.equal(await passenger.getByRole('button', { name: 'Continue to checkout' }).count(), 0);
  const widthFits = () => document.documentElement.scrollWidth <= innerWidth;
  const mobileBar = passenger.getByRole('scrollbar', { name: 'Page scroll' });
  await mobileBar.waitFor();
  const rail = await mobileBar.boundingBox();
  const art = await passenger.locator('.hero-art').boundingBox();
  assert.ok(rail.x > art.x + art.width);
  assert.equal(await passenger.evaluate(() => getComputedStyle(document.documentElement).scrollbarWidth), 'none');
  await passenger.touchscreen.tap(rail.x + rail.width / 2, rail.y + rail.height / 2);
  await expectRoad(passenger, .5);
  const mobileThumb = await passenger.locator('.route-shuttle').boundingBox();
  const cdp = await context.newCDPSession(passenger);
  const touchPoint = y => [{ x: mobileThumb.x + mobileThumb.width / 2, y }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touchPoint(mobileThumb.y + mobileThumb.height / 2) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: touchPoint(rail.y + rail.height * (28 / 360 + .75 * 304 / 360)) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expectRoad(passenger, .75);
  assert.equal(await mobileBar.evaluate(el => getComputedStyle(el).outlineStyle), 'none');
  assert.equal(await passenger.locator('.route-shuttle').evaluate(el => getComputedStyle(el).outlineStyle), 'none');
  if (process.env.TALLY_ROAD_SCREENSHOT) await passenger.screenshot({ path: process.env.TALLY_ROAD_SCREENSHOT });
  await expectStickyHeader(passenger);
  const menuButton = passenger.getByRole('button', { name: 'Menu', exact: true });
  const menuNav = passenger.getByRole('navigation', { name: 'Mobile navigation' });
  await menuButton.click();
  await menuNav.waitFor();
  assert.equal(await menuButton.getAttribute('aria-expanded'), 'true');
  assert.equal(await passenger.evaluate(widthFits), true);
  await passenger.getByRole('switch', { name: 'Dark mode', checked: true }).waitFor();
  await passenger.getByRole('switch', { name: 'Dark mode' }).click();
  await passenger.locator('html[data-theme="light"]').waitFor({ state: 'attached' });
  assert.equal((await passenger.evaluate(palette))[0], 'light');
  assert.equal(await passenger.getByRole('button', { name: 'Use system theme' }).count(), 0);
  assert.equal(await passenger.getByText('ON THE MOVE', { exact: true }).count(), 0);
  assert.equal(await passenger.getByText('Theme', { exact: true }).count(), 1);
  for (const link of ['Home', 'Passenger', 'Driver', 'FAQ']) {
    assert.equal(await menuNav.getByRole('link', { name: link, exact: true }).locator('svg[focusable="false"]').count(), 1);
  }
  assert.match(await passenger.locator('#mobile-navigation').evaluate(el => getComputedStyle(el).backgroundImage), /repeating-linear-gradient/);
  await passenger.getByRole('switch', { name: 'Dark mode' }).click();
  await passenger.locator('html[data-theme="dark"]').waitFor({ state: 'attached' });
  assert.equal((await passenger.evaluate(palette))[0], 'dark');
  await passenger.keyboard.press('Escape');
  await menuNav.waitFor({ state: 'hidden' });
  assert.equal(await menuButton.evaluate(button => document.activeElement === button), true);
  await menuButton.click();
  await menuNav.getByRole('link', { name: 'Driver' }).click();
  await passenger.waitForURL('**/driver');
  assert.equal(await passenger.locator('.landing-scrollbar').count(), 0);
  assert.equal(await passenger.evaluate(() => getComputedStyle(document.documentElement).scrollbarWidth), 'auto');
  await menuNav.waitFor({ state: 'hidden' });
  await menuButton.click();
  await menuNav.getByRole('link', { name: 'FAQ', exact: true }).click();
  await passenger.waitForURL('**/#faq');
  await menuNav.waitFor({ state: 'hidden' });
  const mobileFaq = passenger.getByRole('region', { name: 'Before you board.' });
  const faqHeading = mobileFaq.getByRole('heading');
  await faqHeading.waitFor();
  await passenger.waitForFunction(() => {
    const heading = document.querySelector('#faq-title').getBoundingClientRect();
    const header = document.querySelector('.site-header').getBoundingClientRect();
    return heading.top >= header.bottom && heading.bottom <= innerHeight;
  });
  const offlineQuestion = mobileFaq.locator('summary').filter({ hasText: 'Can I use my ticket without internet?' });
  await offlineQuestion.tap();
  await mobileFaq.getByText('You can open a downloaded ticket offline. The driver still needs internet to verify it.').waitFor();
  assert.equal(await mobileFaq.locator('details[open]').count(), 1);
  assert.equal(await passenger.evaluate(widthFits), true);

  assert.equal(await passenger.evaluate(widthFits), true);
  await passenger.getByRole('link', { name: 'Driver scanner', exact: true }).click();
  await passenger.waitForURL('**/driver');
  await passenger.getByRole('heading', { name: 'Boarding scanner.' }).waitFor();
  assert.equal(await passenger.getByLabel('Email', { exact: true }).count(), 0);
  assert.equal(await passenger.evaluate(widthFits), true);
  await passenger.getByRole('link', { name: 'Back to home' }).click();
  await passenger.getByRole('link', { name: 'Get a ticket', exact: true }).click();
  await passenger.waitForURL('**/passenger');
  const notice = 'Novac test mode. No real money will be charged.';
  await passenger.getByText(notice, { exact: true }).waitFor();
  assert.equal(await passenger.getByText(notice, { exact: true }).count(), 1);
  assert.equal(await passenger.getByRole('button', {
    name: 'Continue to checkout', description: notice,
  }).count(), 1);
  assert.equal(await passenger.getByText('TEST CHECKOUT', { exact: true }).count(), 0);

  assert.equal(await passenger.getByRole('button', { name: /^From / }).evaluate(el => getComputedStyle(el).colorScheme), 'dark');
  assert.equal(await passenger.evaluate(widthFits), true);
  async function expectPassengerProgress(page, step, mobile = true) {
    const steps = page.getByRole('list', { name: 'Passenger steps' });
    const items = steps.getByRole('listitem');
    assert.equal(await items.count(), 3);
    assert.equal(await items.nth(step - 1).getAttribute('aria-current'), 'step');
    assert.deepEqual(await items.evaluateAll(items => items.map(i => i.dataset.stepState)),
      Array.from({ length: 3 }, (_, i) => i + 1 < step ? 'complete' : i + 1 === step ? 'current' : 'upcoming'));
    const layout = await items.evaluateAll(items => items.map(item => ({
      top: item.getBoundingClientRect().top,
      left: item.getBoundingClientRect().left,
      bar: getComputedStyle(item, '::before').display,
      short: getComputedStyle(item.querySelector('.step-label-short')).display,
    })));
    if (mobile) {
      assert.ok(layout.every(item => item.top === layout[0].top && item.bar === 'block' && item.short === 'block'));
      assert.ok(layout[0].left < layout[1].left && layout[1].left < layout[2].left);
    } else {
      assert.ok(layout.every(item => item.short === 'none'));
      assert.ok(layout[0].top < layout[1].top && layout[1].top < layout[2].top);
    }
  }
  await expectPassengerProgress(passenger, 1);
  await passenger.getByText('Choose a route to see the fare.', { exact: true }).waitFor();
  const from = passenger.getByRole('button', { name: /^From / });
  const to = passenger.getByRole('button', { name: /^To / });
  const picker = passenger.getByRole('dialog');
  const stopSearch = picker.getByRole('searchbox', { name: 'Search stops' });
  const option = name => picker.getByRole('listitem').filter({ has: passenger.getByText(name, { exact: true }) }).getByRole('button');
  async function chooseStop(trigger, name, term = name) {
    await trigger.click();
    await stopSearch.fill(term);
    await option(name).click();
    await picker.waitFor({ state: 'hidden' });
  }
  assert.equal(await to.isEnabled(), false);
  await from.click();
  const sheet = await picker.boundingBox();
  assert.ok(sheet && Math.abs(sheet.y + sheet.height - 844) <= 2);
  await stopSearch.fill('not a campus stop');
  await picker.getByText('No stops match.', { exact: false }).waitFor();
  await stopSearch.press('Escape');
  await picker.waitFor({ state: 'hidden' });
  await passenger.waitForFunction(() => document.activeElement?.getAttribute('aria-expanded') === 'false');
  assert.equal(await from.evaluate(el => el === document.activeElement), true);
  await from.click();
  assert.equal(await stopSearch.inputValue(), '');
  await stopSearch.fill('su');
  await stopSearch.press('ArrowDown');
  assert.equal(await option('SUB').evaluate(el => el === document.activeElement), true);
  await passenger.keyboard.press('Enter');
  await picker.waitFor({ state: 'hidden' });
  await to.click();
  assert.equal(await option('Tonkere Gate').count(), 0);
  assert.equal(await option('DSA / Ajose / Faculty of Agric').count(), 0);
  await option('Faculty of Agric').waitFor();
  await option('Ajose').waitFor();
  await stopSearch.fill('road 1');
  await option('Road 1 Gate').getByText('₦200.00').waitFor();
  assert.equal(await option('Road 1 Gate').isEnabled(), true);
  await stopSearch.fill('dsa');
  await stopSearch.press('Enter');
  await picker.waitFor({ state: 'hidden' });
  await passenger.locator('.fare-card').getByText('₦100.00', { exact: true }).waitFor();
  await chooseStop(from, 'Hall');
  assert.match(await to.textContent(), /Choose a destination/);
  assert.equal(await passenger.getByRole('button', { name: 'Continue to checkout' }).isEnabled(), false);
  await to.click();
  await option('Market').getByText('₦100.00').waitFor();
  await option('SUB').getByText('₦100.00').waitFor();
  assert.equal(await option('Road 1 Gate').count(), 0);
  await stopSearch.fill('intl school');
  await option('Int’l School').waitFor();
  assert.equal(await option('ICT').count(), 0);
  await picker.getByRole('button', { name: 'Close stop picker' }).click();
  await chooseStop(to, 'ICT', 'ic');
  await passenger.locator('.fare-card').getByText('₦200.00', { exact: true }).waitFor();
  await chooseStop(from, 'SUB');
  await chooseStop(to, 'Road 7 Gate', 'road 7');
  await passenger.locator('.fare-card').getByText('₦300.00', { exact: true }).waitFor();
  await chooseStop(from, 'Road 7 Gate');
  await chooseStop(to, 'Market', 'mark');
  await passenger.locator('.fare-card').getByText('₦400.00', { exact: true }).waitFor();
  await passenger.getByLabel('First name').fill('Demo');
  await passenger.getByLabel('Last name').fill('Passenger');
  await passenger.getByLabel('Email', { exact: true }).fill('demo@example.test');
  const fareSummary = passenger.locator('.fare-card');
  await fareSummary.getByText('Road 7 Gate → Market', { exact: true }).waitFor();
  const fareSize = () => fareSummary.locator('strong').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  assert.ok(await fareSize() >= 27);
  await passenger.setViewportSize({ width: 320, height: 700 });
  await expectPassengerProgress(passenger, 1);
  assert.equal(await passenger.evaluate(widthFits), true);
  assert.ok(await fareSize() >= 27);
  if (process.env.TALLY_PASSENGER_SCREENSHOT) {
    await passenger.screenshot({ path: process.env.TALLY_PASSENGER_SCREENSHOT, fullPage: true });
  }
  await passenger.setViewportSize({ width: 1440, height: 900 });
  await expectPassengerProgress(passenger, 1, false);
  assert.ok(await fareSize() >= 40);
  await to.click();
  const desktopPicker = await picker.boundingBox();
  assert.ok(desktopPicker && Math.abs(desktopPicker.x + desktopPicker.width / 2 - 720) < 2);
  await option('Market').getByText('₦400.00', { exact: true }).waitFor();
  await picker.getByRole('button', { name: 'Close stop picker' }).click();
  await passenger.setViewportSize({ width: 390, height: 844 });
  const waitBus = passenger.locator('[data-payment-wait]');
  const checkoutEndpoint = origin + '/api/payment-attempts';
  let finishOpening;
  const opening = new Promise(resolve => { finishOpening = resolve; });
  await passenger.route(checkoutEndpoint, async route => {
    await opening;
    await route.fulfill({ status: 503, json: { error: 'Checkout could not start.' } });
  }, { times: 1 });
  assert.equal(await waitBus.count(), 0);
  await passenger.getByRole('button', { name: 'Continue to checkout' }).click();
  assert.equal(await passenger.getByRole('button', { name: 'Opening Novac checkout…' }).isDisabled(), true);
  await waitBus.waitFor({ state: 'visible' });
  assert.notEqual(await waitBus.locator('svg').evaluate(el => getComputedStyle(el.parentElement).animationName), 'none');
  finishOpening();
  await passenger.getByText('Checkout could not start.').waitFor();
  await waitBus.waitFor({ state: 'detached' });
  await passenger.getByRole('button', { name: 'Try again' }).click();
  await passenger.waitForURL('**/payment/return?reference=*');
  await expectPassengerProgress(passenger, 2);

  let finishChecking;
  const checking = new Promise(resolve => { finishChecking = resolve; });
  await passenger.route('**/api/payment-attempts/*/verify', async route => {
    await checking;
    await route.continue();
  }, { times: 1 });
  await passenger.emulateMedia({ reducedMotion: 'reduce' });
  await passenger.getByRole('button', { name: 'Check payment status' }).click();
  assert.equal(await passenger.getByRole('button', { name: 'Checking your payment…' }).isDisabled(), true);
  await waitBus.waitFor({ state: 'visible' });
  assert.equal(await waitBus.locator('svg').evaluate(el => getComputedStyle(el.parentElement).animationName), 'none');
  finishChecking();
  await passenger.getByRole('heading', { name: 'Payment pending' }).waitFor();
  await waitBus.waitFor({ state: 'detached' });
  await passenger.emulateMedia({ reducedMotion: 'no-preference' });
  await passenger.getByText('Don’t pay again yet.', { exact: false }).waitFor();
  assert.equal(await passenger.getByRole('img', { name: 'Boarding ticket QR code' }).count(), 0);
  await passenger.evaluate(() => {
    window.tallyPassLabels = [];
    const original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function(text, ...args) {
      window.tallyPassLabels.push(text);
      return original.call(this, text, ...args);
    };
  });
  await passenger.getByRole('button', { name: 'Check again' }).click();
  const showTicket = passenger.getByRole('button', { name: 'Show your ticket' });
  await showTicket.waitFor();
  assert.equal(await waitBus.count(), 0);
  const currentStep = passenger.locator('[aria-current="step"]');
  assert.match(await currentStep.textContent(), /Confirm payment/);
  assert.equal(await passenger.getByRole('img', { name: 'Boarding ticket QR code' }).count(), 0);
  await showTicket.click();
  assert.match(await currentStep.textContent(), /Show your ticket/);
  await expectPassengerProgress(passenger, 3);
  assert.match(await passenger.locator('figcaption').textContent(), /Road 7 Gate → Market.*Fare: ₦400\.00/s);
  assert.match(await passenger.locator('figcaption').textContent(), /Tally Pay test ticket/);
  const ticketLabels = await passenger.evaluate(() => window.tallyPassLabels);
  assert.ok(ticketLabels.includes('TEST TICKET'));
  assert.ok(ticketLabels.some(label => label.startsWith('FARE ')));
  assert.ok(!ticketLabels.some(label => label.startsWith('TEST FARE ')));

  assert.match(await passenger.locator('figcaption').textContent(), /Valid until .* (?:AM|PM)\. Boarding code:/);
  assert.doesNotMatch(await passenger.locator('figcaption').textContent(), /single use|WAT/i);
  assert.equal(await passenger.getByRole('heading', { name: 'Show your ticket' }).evaluate(el => el === document.activeElement), true);
  assert.equal(await passenger.evaluate(widthFits), true);
  const qr = passenger.getByRole('img', { name: 'Boarding ticket QR code' });
  if (process.env.TALLY_PASS_SCREENSHOT) await passenger.screenshot({ path: process.env.TALLY_PASS_SCREENSHOT, fullPage: true });
  await passenger.setViewportSize({ width: 1440, height: 900 });
  assert.equal(await currentStep.isVisible(), true);
  assert.equal(await passenger.evaluate(widthFits), true);
  assert.ok((await qr.boundingBox()).x > (await currentStep.boundingBox()).x);
  await passenger.setViewportSize({ width: 390, height: 844 });
  await qr.waitFor();
  const boardingCode = await passenger.locator('code').textContent();
  assert.match(boardingCode, /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{3}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{3}$/);
  await passenger.getByRole('button', { name: 'Copy code' }).click();
  await passenger.getByText('Boarding code copied.', { exact: true }).waitFor();
  assert.equal(await passenger.evaluate(() => navigator.clipboard.readText()), boardingCode);
  await passenger.evaluate(() => {
    navigator.clipboard.writeText = async () => { throw new Error('Clipboard unavailable'); };
  });
  await passenger.getByRole('button', { name: 'Copy code' }).click();
  assert.equal(await passenger.getByRole('textbox', { name: 'Boarding code' }).inputValue(), boardingCode);


  const [download] = await Promise.all([
    passenger.waitForEvent('download'), passenger.getByRole('link', { name: 'Download ticket', exact: true }).click(),
  ]);
  assert.equal(download.suggestedFilename(), 'tally-pay-ticket.png');
  const png = await readFile(await download.path());
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  const qrSource = 'data:image/png;base64,' + png.toString('base64');
  assert.equal(await qr.getAttribute('src'), qrSource, 'the displayed pass is the downloaded image');
  const savedImage = await passenger.evaluate(async src => {
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    return { pixels: Array.from(ctx.getImageData(0, 0, canvas.width, canvas.height).data), width: canvas.width, height: canvas.height };
  }, qrSource);
  const ticket = jsQR(new Uint8ClampedArray(savedImage.pixels), savedImage.width, savedImage.height)?.data;
  assert.match(ticket, /^[a-f0-9-]{36}$/);
  const savedCode = (await db.query('SELECT code FROM tally_pay.boarding_codes WHERE ticket_id = $1', [ticket])).rows[0].code;
  assert.equal(savedCode, boardingCode.replace('-', ''));
  const qrOnly = await context.newPage();
  await qrOnly.route('**/verify', route => route.fulfill({ status: 200, json: { status: 'verified', ticket: {
    id: ticket, boardingCode: null, redeemedAt: null, expiresAt: new Date(Date.now() + 600000).toISOString(),
    origin: 'Road 7 Gate', destination: 'Market',
  } } }));
  await qrOnly.goto(passenger.url());
  await qrOnly.getByRole('button', { name: 'Check payment status' }).click();
  await qrOnly.getByRole('button', { name: 'Show your ticket' }).click();
  await qrOnly.getByRole('img', { name: 'Boarding ticket QR code' }).waitFor();
  assert.equal(await qrOnly.getByRole('link', { name: 'Download ticket' }).count(), 1);
  assert.equal(await qrOnly.getByRole('button', { name: /copy/i }).count(), 0);
  const qrOnlyCaption = await qrOnly.locator('figcaption').textContent();
  assert.match(qrOnlyCaption, /Show this QR to board/);
  assert.ok(!qrOnlyCaption.includes(ticket));
  await qrOnly.close();
  const passPixel = (x, y) => savedImage.pixels.slice((y * savedImage.width + x) * 4, (y * savedImage.width + x) * 4 + 4);
  assert.deepEqual(passPixel(70, 592), [37, 51, 44, 255], 'dark road replaces the divider');
  assert.deepEqual(passPixel(320, 599), [206, 250, 121, 255], 'lime shuttle sits on the road');
  for (const x of [20, 619]) {
    assert.equal(passPixel(x, 598)[3], 0, 'the card itself has a transparent notch at the road');
    assert.deepEqual(passPixel(x, 570), [248, 245, 232, 255], 'the paper above the notch stays intact');
    assert.deepEqual(passPixel(x, 630), [248, 245, 232, 255], 'the paper below the notch stays intact');
  }
  for (const x of [42, 597]) {
    const [red, , , alpha] = passPixel(x, 594);
    assert.ok(red < 37 && alpha === 255, 'the road fades into the outline beside each notch');
  }

  const scanRequest = (key, requestOrigin) => fetch(origin + '/api/driver/scans', {
    method: 'POST', headers: { origin: requestOrigin, authorization: 'Bearer ' + key, 'content-type': 'application/json' },
    body: JSON.stringify({ ticketId: ticket }),
  });
  assert.equal((await scanRequest(driverKey, 'https://other.example')).status, 403);
  assert.equal((await scanRequest('0'.repeat(64), origin)).status, 401);

  const driver = await context.newPage();
  // Feed the downloaded passenger ticket to the camera path with a synthetic media stream.
  await driver.addInitScript(source => {
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 760;
      const img = new Image();
      img.src = source;
      await img.decode();
      const stream = canvas.captureStream(10);
      window.fixtureCameraTrack = stream.getVideoTracks()[0];
      const paint = () => {
        if (window.fixtureCameraTrack.readyState === 'ended') return;
        canvas.getContext('2d').drawImage(img, 0, 0);
        requestAnimationFrame(paint);
      };
      requestAnimationFrame(paint);
      return stream;
    };
  }, qrSource);
  await driver.goto(origin + '/driver?mode=key');
  const accessKey = driver.getByLabel('Driver access key');
  const codeField = driver.getByRole('textbox', { name: 'Boarding code', exact: true });
  const slots = driver.locator('.boarding-code-slot');
  const redeemButton = driver.getByRole('button', { name: 'Redeem ticket' });
  await accessKey.fill(driverKey);
  assert.deepEqual(await accessKey.evaluate(input => [input.type, input.form, getComputedStyle(input).getPropertyValue('-webkit-text-security')]), ['text', null, 'disc']);
  assert.equal(await codeField.evaluate(input => input.form.querySelectorAll('input[type="password"]').length), 0);
  assert.equal(await slots.count(), 6);
  assert.equal(await driver.getByText(/full ticket id/i).count(), 0);
  await driver.setViewportSize({ width: 320, height: 700 });
  assert.equal(await driver.evaluate(widthFits), true);
  const leftSlot = await slots.first().boundingBox();
  const rightSlot = await slots.last().boundingBox();
  assert.ok(rightSlot.x > leftSlot.x && rightSlot.x + rightSlot.width <= 320);
  await codeField.pressSequentially('k7m');
  assert.deepEqual(await slots.allTextContents(), ['K', '7', 'M', '', '', '']);
  assert.equal(await redeemButton.isEnabled(), false);
  await codeField.press('Backspace');
  assert.equal(await codeField.inputValue(), 'K7');
  await codeField.fill('');
  await driver.setViewportSize({ width: 390, height: 844 });
  await driver.getByRole('button', { name: 'Scan QR' }).click();
  await driver.getByRole('heading', { name: 'Boarding accepted' }).waitFor();
  await driver.getByText('Road 7 Gate → Market', { exact: true }).waitFor();
  assert.equal(await driver.evaluate(() => window.fixtureCameraTrack.readyState), 'ended');
  await driver.getByRole('button', { name: 'Scan next ticket' }).click();
  await driver.getByRole('heading', { name: 'Already used' }).waitFor();
  assert.equal(await driver.evaluate(() => window.fixtureCameraTrack.readyState), 'ended');
  // The human-readable code reaches the same redeemed ticket as its QR.
  const scansUrl = origin + '/api/driver/scans';
  const plainCode = boardingCode.replace('-', '');
  const pasteInto = (field, value) => field.evaluate((input, text) => {
    const data = new DataTransfer();
    data.setData('text/plain', text);
    input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, value);
  await pasteInto(codeField, boardingCode.toLowerCase().replace('-', ' '));
  assert.equal(await codeField.inputValue(), plainCode);
  assert.deepEqual(await slots.allTextContents(), plainCode.split(''));
  if (process.env.TALLY_DRIVER_SCREENSHOT) {
    await codeField.scrollIntoViewIfNeeded();
    await driver.locator('.driver-ticket-form').screenshot({ path: process.env.TALLY_DRIVER_SCREENSHOT });
  }
  const [shortCodeResult] = await Promise.all([
    driver.waitForResponse(response => response.url() === scansUrl && response.request().method() === 'POST'),
    codeField.press('Enter'),
  ]);
  assert.equal(shortCodeResult.status(), 409);
  assert.deepEqual(await shortCodeResult.json(), { status: 'used' });
  await driver.getByRole('heading', { name: 'Already used' }).waitFor();
  // Exercise a successful manual submission with Enter, without clearing the session key.
  const manualCode = 'K7M4RX';
  await driver.route(scansUrl, route => {
    const request = route.request();
    assert.equal(request.headers().authorization === 'Bearer ' + driverKey, true);
    assert.deepEqual(request.postDataJSON(), { ticketId: manualCode });
    return route.fulfill({ status: 200, json: { status: 'accepted', origin: 'Manual Stop A', destination: 'Manual Stop B' } });
  });
  await pasteInto(codeField, ticket); // A UUID cannot be pasted as a manual credential.
  assert.equal(await codeField.inputValue(), plainCode);
  await pasteInto(codeField, manualCode);
  assert.equal(await codeField.inputValue(), manualCode);
  await codeField.press('Enter');
  await driver.getByText('Manual Stop A → Manual Stop B', { exact: true }).waitFor();
  assert.equal(await codeField.inputValue(), '');
  assert.equal(await accessKey.inputValue() === driverKey, true);
  await driver.unroute(scansUrl);
  // Check the expired result through the driver's real manual redemption UI.
  const expiredCode = 'NT46WY';
  await driver.route(origin + '/api/driver/scans', route => route.fulfill({ status: 410, json: { status: 'expired' } }));
  await codeField.fill(expiredCode);
  await driver.getByRole('button', { name: 'Redeem ticket' }).click();
  await driver.getByRole('heading', { name: 'Ticket expired' }).waitFor();
  assert.equal(await driver.getByText(/full ticket id/i).count(), 0);
  await driver.reload();
  assert.equal(await accessKey.inputValue(), '');
  await passenger.reload();
  await passenger.getByRole('button', { name: 'Check payment status' }).click();
  await passenger.getByRole('heading', { name: 'Already used' }).waitFor();
  assert.equal(await passenger.getByRole('img', { name: 'Boarding ticket QR code' }).count(), 0);

  // The same checkout and driver pages work without an operator key.
  const judge = await context.newPage();
  await judge.goto(origin + '/driver');
  assert.equal(await judge.getByLabel('Driver access key').count(), 0);
  assert.equal(await judge.getByRole('button', { name: 'Scan QR' }).isEnabled(), true);
  const startJudgeCheckout = () => context.request.post(origin + '/api/payment-attempts', {
    headers: { origin }, data: { routeId: 'oau-sub-market', buyer: {
      firstName: 'Test', lastName: 'Judge', email: 'judge@example.com',
    } },
  });
  async function issueJudgeTicket() {
    const checkout = await startJudgeCheckout();
    assert.equal(checkout.status(), 201);
    const { reference } = await checkout.json();
    const verify = () => context.request.post(origin + '/api/payment-attempts/' + reference + '/verify', { headers: { origin } });
    const pending = await verify();
    assert.equal(pending.status(), 200);
    assert.equal((await pending.json()).status, 'pending');
    const verified = await verify();
    assert.equal(verified.status(), 200);
    const result = await verified.json();
    assert.equal(result.status, 'verified');
    return result.ticket;
  }
  function scanWithoutSession(ticketId) {
    return fetch(scansUrl, { method: 'POST', headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ ticketId }) });
  }
  const judgeTicket = await issueJudgeTicket();
  assert.equal((await scanWithoutSession(judgeTicket.boardingCode)).status, 401);
  const unrelated = await browser.newContext();
  await unrelated.addCookies([{ name: 'tally_buyer', value: randomBytes(32).toString('hex'), url: origin }]);
  const guardBefore = (await db.query('SELECT misses FROM tally_pay.boarding_code_guard WHERE singleton')).rows[0].misses;
  assert.equal((await unrelated.request.post(scansUrl, { headers: { origin }, data: { ticketId: judgeTicket.boardingCode } })).status(), 404);
  assert.equal((await db.query('SELECT misses FROM tally_pay.boarding_code_guard WHERE singleton')).rows[0].misses, guardBefore);
  await unrelated.close();
  const judgeCode = judge.getByRole('textbox', { name: 'Boarding code', exact: true });
  for (const outcome of ['Boarding accepted', 'Already used']) {
    await judgeCode.fill(judgeTicket.boardingCode);
    await judge.getByRole('button', { name: 'Redeem ticket' }).click();
    await judge.getByRole('heading', { name: outcome }).waitFor();
  }
  const cameraTicket = await issueJudgeTicket();
  assert.equal((await scanWithoutSession(cameraTicket.id)).status, 200);
  assert.equal((await scanWithoutSession(cameraTicket.id)).status, 409);
  await judge.close();
  console.log('Passed: keyless sandbox driver page redeems actual checkout tickets, scopes short codes, and rejects repeat scans.');

  const account = await context.newPage();
  await account.goto(origin + '/driver?mode=account');
  assert.equal(await account.getByRole('button', { name: 'Scan QR' }).count(), 0);
  assert.equal(await account.evaluate(widthFits), true);
  const accountKey = account.getByLabel('Demo access key');
  await accountKey.fill('0'.repeat(64));
  await account.getByRole('button', { name: 'Sign in as Demo Driver' }).click();
  await account.getByRole('alert').filter({ hasText: 'Enter the correct driver access key.' }).waitFor();
  await accountKey.fill(driverKey);
  await account.getByRole('button', { name: 'Sign in as Demo Driver' }).click();
  await account.getByRole('heading', { name: 'Signed in as Demo Driver' }).waitFor();
  const demoCookie = (await context.cookies()).find(cookie => cookie.name === 'tally_demo_driver');
  assert.equal(demoCookie.httpOnly, true);
  assert.equal(demoCookie.sameSite, 'Strict');
  assert.equal(demoCookie.value.includes(driverKey), false);
  await account.reload();
  await account.getByRole('heading', { name: 'Signed in as Demo Driver' }).waitFor();
  await db.exec(`INSERT INTO tally_pay.payment_attempts (reference, buyer_hash, route_id, fare_minor, currency, provider_mode, status, verified_at)
    VALUES ('demo-account-fixture', repeat('0',64), 'demo-shuttle', 20000, 'NGN', 'test', 'verified', now());
    INSERT INTO tally_pay.tickets (id, payment_reference, expires_at)
    VALUES ('54bc78d2-449a-4abe-9e22-3aab006b17c1', 'demo-account-fixture', now() + interval '1 hour');
    INSERT INTO tally_pay.boarding_codes (ticket_id, code) VALUES ('54bc78d2-449a-4abe-9e22-3aab006b17c1', 'N7M4KX');`);
  const demoCode = account.getByRole('textbox', { name: 'Boarding code', exact: true });
  await demoCode.fill('N7M4KX');
  await account.getByRole('button', { name: 'Redeem ticket' }).click();
  await account.getByRole('heading', { name: 'Boarding accepted' }).waitFor();
  await demoCode.fill('N7M4KX');
  await account.getByRole('button', { name: 'Redeem ticket' }).click();
  await account.getByRole('heading', { name: 'Already used' }).waitFor();
  await account.getByRole('button', { name: 'Sign out' }).click();
  await account.getByRole('button', { name: 'Sign in as Demo Driver' }).waitFor();
  assert.equal(await account.getByRole('button', { name: 'Scan QR' }).count(), 0);
  assert.equal((await context.request.post(scansUrl, { headers: { origin }, data: { ticketId: 'N7M4KX' } })).status(), 404);
  console.log('Passed: demo-account sign-in, persistent browser session, redemption, duplicate rejection, sign-out and blocked unsigned scan.');

  console.log('Passed: mocked checkout → Step 3 → downloaded PNG QR → camera redemption → short-code repeat rejection; auth, origin, camera cleanup, system/manual theme, persisted overrides, mobile menu, accessible FAQ, reversible landing route, reduced motion, and empty/error selector states verified.');
} finally {
  await browser?.close();
  if (next && next.exitCode === null) {
    const exited = once(next, 'exit');
    next.kill();
    await exited;
  }
  await socket.stop();
  await db.close();
}
