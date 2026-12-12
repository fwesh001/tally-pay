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
  await db.exec(await readFile(new URL('../db/001_init.sql', import.meta.url), 'utf8'));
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
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await desktop.goto(origin);
  await desktop.getByRole('heading', { name: 'Your ride. Your ticket.' }).waitFor();
  assert.equal(await desktop.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  if (process.env.TALLY_SCREENSHOT_PATH) await desktop.screenshot({ path: process.env.TALLY_SCREENSHOT_PATH, fullPage: true });
  await desktop.close();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await context.route(/^https?:\/\//, async route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (url.origin === 'https://checkout.novacpayment.com' && url.pathname === '/pay/fixture') {
      return route.fulfill({ status: 302, headers: { location: origin + '/payment/return' + url.search } });
    }
    await route.abort('blockedbyclient');
  });

  const rider = await context.newPage();
  await rider.goto(origin);
  await rider.getByRole('heading', { name: 'Your ride. Your ticket.' }).waitFor();
  assert.equal(await rider.getByRole('button', { name: 'Continue to test checkout' }).count(), 0);
  const widthFits = () => document.documentElement.scrollWidth <= innerWidth;
  assert.equal(await rider.evaluate(widthFits), true);
  await rider.getByRole('link', { name: 'Driver scanner', exact: true }).click();
  await rider.waitForURL('**/driver');
  await rider.getByRole('heading', { name: 'Boarding scanner.' }).waitFor();
  assert.equal(await rider.getByLabel('Test email').count(), 0);
  assert.equal(await rider.evaluate(widthFits), true);
  await rider.getByRole('link', { name: 'Back to home' }).click();
  await rider.getByRole('link', { name: 'Get a ticket', exact: true }).click();
  await rider.waitForURL('**/rider');
  assert.equal(await rider.evaluate(widthFits), true);
  await rider.getByLabel('First name').fill('Demo');
  await rider.getByLabel('Last name').fill('Rider');
  await rider.getByLabel('Test email').fill('demo@example.test');
  await rider.getByRole('button', { name: 'Continue to test checkout' }).click();
  await rider.waitForURL('**/payment/return?reference=*');
  await rider.getByRole('button', { name: 'Check payment status' }).click();
  const qr = rider.getByRole('img', { name: 'Boarding ticket QR code' });
  await qr.waitFor();
  const qrSource = await qr.getAttribute('src');
  const ticket = await rider.locator('code').textContent();
  assert.match(ticket, /^[a-f0-9-]{36}$/);

  const scanRequest = (key, requestOrigin) => fetch(origin + '/api/driver/scans', {
    method: 'POST', headers: { origin: requestOrigin, authorization: 'Bearer ' + key, 'content-type': 'application/json' },
    body: JSON.stringify({ ticketId: ticket }),
  });
  assert.equal((await scanRequest(driverKey, 'https://other.example')).status, 403);
  assert.equal((await scanRequest('0'.repeat(64), origin)).status, 401);

  const driver = await context.newPage();
  // Feed the actual rider QR to the camera path with a synthetic media stream.
  await driver.addInitScript(source => {
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 240;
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
  await driver.goto(origin + '/driver');
  await driver.getByLabel('Driver access key').fill(driverKey);
  await driver.getByRole('button', { name: 'Scan QR' }).click();
  await driver.getByText('Boarding accepted: Demo Stop A → Demo Stop B').waitFor();
  assert.equal(await driver.evaluate(() => window.fixtureCameraTrack.readyState), 'ended');
  await driver.getByLabel('Ticket ID').fill(ticket);
  await driver.getByRole('button', { name: 'Redeem ticket' }).click();
  await driver.getByText('Already used.', { exact: true }).waitFor();
  await rider.reload();
  await rider.getByRole('button', { name: 'Check payment status' }).click();
  await rider.getByRole('heading', { name: 'Already used' }).waitFor();
  assert.equal(await rider.getByRole('img', { name: 'Boarding ticket QR code' }).count(), 0);

  console.log('Passed: mocked checkout → rider QR → camera redemption → repeat rejection; auth, origin, and camera cleanup verified.');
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
