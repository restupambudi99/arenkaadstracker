import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openNumbers } from '../vendor/wa-numbers.mjs';

function mockSocket() {
  return { ev: new EventEmitter(), ended: 0, end() { this.ended++; } };
}
async function setup(t, makeSocket, extra = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'cspoint-wa-numbers-test-'));
  const numbers = await openNumbers({ sessionDir: join(dir, 'session'), makeSocket,
    useAuth: async () => ({ state: { creds: {} }, saveCreds: async () => {} }),
    closeCodes: { loggedOut: 401, restartRequired: 515 }, messages: {}, onMessages: () => {}, onOpen: () => {}, ...extra });
  t.after(async () => { numbers.close(); await rm(dir, { recursive: true }); });
  return numbers;
}

test('405 invalidates the version without deleting the session or looping an unpaired slot', async t => {
  const socket = mockSocket(); let invalidations = 0;
  const numbers = await setup(t, async () => socket, { onVersionRejected: () => invalidations++ });
  const number = numbers.get('default');
  await number.connect();
  socket.ev.emit('connection.update', { connection: 'close', lastDisconnect: { error: { output: { statusCode: 405 }, message: 'Connection Failure' } } });
  assert.equal(invalidations, 1);
  assert.equal(number.view().lastClose.code, 405);
  assert.equal(number.status, 'idle');
  assert.equal(number.view().retryPending, false);
  assert.equal(number.socket, null);
  assert.equal(socket.ended, 0, 'a closed WhatsApp stream must not receive another close frame');
});

test('shutdown retires an asynchronously created socket before it can update slot state', async t => {
  let finish; const socket = mockSocket();
  const numbers = await setup(t, () => new Promise(resolve => { finish = resolve; }));
  const number = numbers.get('default');
  const connecting = number.connect();
  numbers.close(); finish(socket); await connecting;
  assert.equal(socket.ended, 1);
  assert.equal(number.socket, null);
  assert.equal(socket.ev.listenerCount('connection.update'), 0);
});

test('405 on a paired number preserves authentication and schedules a retry', async t => {
  const socket = mockSocket(); let loads = 0;
  const creds = { registered: true, me: { id: '6280000000000:1@s.whatsapp.net' } };
  const numbers = await setup(t, async auth => { assert.equal(auth.creds, creds); return socket; }, {
    useAuth: async () => { loads++; return { state: { creds }, saveCreds: async () => {} }; },
  });
  const number = numbers.get('default');
  await number.connect();
  socket.ev.emit('connection.update', { connection: 'close', lastDisconnect: { error: { output: { statusCode: 405 } } } });
  assert.equal(number.status, 'disconnected');
  assert.equal(number.hasSession, true);
  assert.equal(number.view().retryPending, true);
  assert.equal(loads, 1, 'authentication must not be reset or reloaded after a protocol rejection');
});

test('concurrent requests share one socket and a successful connection clears the old close', async t => {
  let finish, calls = 0; const socket = mockSocket();
  const numbers = await setup(t, () => { calls++; return new Promise(resolve => { finish = resolve; }); });
  const number = numbers.get('default');
  const connecting = number.connect();
  await number.request(); await number.connect(); assert.equal(calls, 1);
  finish(socket); await connecting;
  number.lastClose = { code: 405 };
  socket.ev.emit('connection.update', { connection: 'open' });
  assert.equal(number.status, 'connected');
  assert.equal(number.lastClose, null);
  assert.equal(number.socket, socket);
});
