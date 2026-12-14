import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDemoSession, DEMO_DRIVER_TTL, validDemoSession } from '../lib/demo-driver';

test('demo session expires and cannot outlive key rotation', () => {
  const key = randomBytes(32).toString('hex');
  const now = 1_800_000_000_000;
  const session = createDemoSession(key, now)!;
  assert.equal(validDemoSession(session, key, now), true);
  assert.equal(validDemoSession(session, key, now + DEMO_DRIVER_TTL * 1000), false);
  assert.equal(validDemoSession(session, randomBytes(32).toString('hex'), now), false);
  assert.equal(validDemoSession(session + '0', key, now), false);
  assert.equal(validDemoSession(session, undefined, now), false);
  assert.equal(createDemoSession('short'), null);
  assert.ok(!session.includes(key));
});
