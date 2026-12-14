import { test } from 'node:test';
import assert from 'node:assert/strict';
import QRCode from 'qrcode';
import decodeQr from 'jsqr';
import { authorizeDriver, parseTicketId } from '../lib/driver';

test('driver key must be configured and match exactly', () => {
  const key = 'a'.repeat(64);
  assert.throws(() => authorizeDriver(null, undefined), { status: 503 });
  assert.throws(() => authorizeDriver(null, 'abcd'), { status: 503 });
  assert.throws(() => authorizeDriver(null, key), { status: 401 });
  assert.throws(() => authorizeDriver('Bearer ' + 'b'.repeat(64), key), { status: 401 });
  assert.doesNotThrow(() => authorizeDriver('Bearer ' + key, key));
});
test('QR produced by the passenger can be decoded into the UUID accepted by the scanner', () => {
  const id = '12345678-aaaa-4aaa-8aaa-bbbbbbbbbbbb';
  const code = QRCode.create(id).modules;
  const width = (code.size + 8) * 8;
  const pixels = new Uint8ClampedArray(width * width * 4).fill(255);
  for (let y = 0; y < code.size; y++) {
    for (let x = 0; x < code.size; x++) {
      if (!code.get(y, x)) continue;
      for (let dy = 0; dy < 8; dy++) {
        for (let dx = 0; dx < 8; dx++) {
          const i = (((y + 4) * 8 + dy) * width + (x + 4) * 8 + dx) * 4;
          pixels[i] = pixels[i + 1] = pixels[i + 2] = 0;
        }
      }
    }
  }
  assert.equal(parseTicketId({ ticketId: decodeQr(pixels, width, width)?.data }), id);
  assert.equal(parseTicketId({ ticketId: ' ' + id.toUpperCase() + ' ' }), id);
  assert.throws(() => parseTicketId({ ticketId: 'https://example.test/' + id }), { status: 400 });
});

test('driver accepts spoken-code formats but not ambiguous characters or four digits', () => {
  for (const input of ['k7m4rx', 'k7M-4rx', ' K7M 4RX ']) assert.equal(parseTicketId({ ticketId: input }), 'K7M4RX');
  for (const input of ['1234', 'K7O4RX', 'K7M--4RX', 'K7M4R1']) assert.throws(() => parseTicketId({ ticketId: input }), { status: 400 });
});
