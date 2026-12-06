import test from 'node:test';
import assert from 'node:assert/strict';
import { createWaVersion } from '../wa-version.mjs';

const old = [2, 3000, 1043857760], current = [2, 3000, 1057588976];

test('all slots share a live revision lookup; expiry and 405 invalidate the cache', async () => {
  let time = 0, calls = 0;
  const versions = createWaVersion({ fallback: old, now: () => time, ttl: 100, retryAfter: 10, lookup: async ({ signal }) => {
    assert.ok(signal instanceof AbortSignal); calls++; return { version: current, isLatest: true };
  } });
  const results = await Promise.all([versions.get(), versions.get(), versions.get()]);
  assert.equal(calls, 1);
  assert.deepEqual(results, [current, current, current]);
  await versions.get(); assert.equal(calls, 1);
  time = 20; versions.invalidate();
  await versions.get(); assert.equal(calls, 2);
  time = 121; await versions.get(); assert.equal(calls, 3);
});

test('failed or malformed responses cannot replace a known-good revision or hammer the lookup', async () => {
  let time = 0, calls = 0;
  const versions = createWaVersion({ fallback: old, now: () => time, ttl: 100, retryAfter: 10, warn: () => {}, lookup: async () => {
    calls++;
    if (calls === 1) return { version: current, isLatest: true };
    if (calls === 2) return { version: [2, 'invalid', 1], isLatest: true };
    if (calls === 3) return { version: old, isLatest: false };
    throw new Error('offline');
  } });
  assert.deepEqual(await versions.get(), current);
  time = 100;
  assert.deepEqual(await versions.get(), current);
  assert.deepEqual(await versions.get(), current); assert.equal(calls, 2);
  time = 110; assert.deepEqual(await versions.get(), current);
  time = 120; assert.deepEqual(await versions.get(), current);
  assert.equal(calls, 4);
});

test('offline first startup retains the bundled fallback and can recover on the next attempt', async () => {
  let time = 0;
  const versions = createWaVersion({ fallback: old, now: () => time, retryAfter: 10, warn: () => {}, lookup: async () => {
    if (!time) throw new Error('offline');
    return { version: current, isLatest: true };
  } });
  assert.deepEqual(await versions.get(), old);
  time = 10; assert.deepEqual(await versions.get(), current);
});
