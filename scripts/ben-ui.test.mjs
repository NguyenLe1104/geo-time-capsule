import assert from 'node:assert/strict';
import { test } from 'node:test';

import { highlight, pinDiagram, searchMemories, waitingMail } from '../src/domain/journal.ts';

test('mail previews respect server time and preserve order inside each status', () => {
  const wait = { status: 'not_due', unlock_at: '2020-01-01T00:00:00Z' };
  const due = { status: 'due', unlock_at: '2080-01-01T00:00:00Z' };
  const later = { ...wait, title: 'second' };
  const items = Object.freeze([wait, { status: 'opened' }, later, due]);
  assert.deepEqual(waitingMail(items), [due, wait]);
  assert.deepEqual(waitingMail([{ status: 'opened' }]), []);
});

test('memory search handles Vietnamese, decomposed marks, blank input and an empty result', () => {
  const entries = [{ title: 'Đà Nẵng' }, { title: 'Gặp cậu ở bến'.normalize('NFD') }];
  assert.deepEqual(searchMemories(entries, '  DA nang'), [entries[0]]);
  assert.deepEqual(searchMemories(entries, 'ben'), [entries[1]]);
  assert.deepEqual(searchMemories(entries, '  '), entries);
  assert.deepEqual(searchMemories(entries, 'sáng'), []);
});

test('highlights a prior year on the local calendar then falls back to the latest', () => {
  const today = new Date(2026, 11, 21, 7);
  const recent = { unlocked_at: today.toISOString() };
  const old = { unlocked_at: new Date(2025, 11, 21, 23).toISOString() };
  assert.equal(highlight([], today), undefined);
  assert.equal(highlight([recent, old], today), old);
  assert.equal(highlight([recent, old], new Date(2026, 11, 22)), recent);
});

test('pin diagram hides radar targets even if a response accidentally includes a center', () => {
  const origin = { latitude: 0, longitude: 0 };
  const pin = { discovery_mode: 'pin', distance_m: 1000, center: { latitude: 0, longitude: 0.01 } };
  const points = pinDiagram(origin, [pin, { ...pin, discovery_mode: 'radar' }, { ...pin, center: undefined }]);
  assert.equal(points.length, 1);
  assert.equal(points[0].x, 0.5);
  assert.equal(Math.abs(points[0].y), 0);
  assert.equal(pinDiagram(origin, [{ ...pin, center: origin }])[0].x, 0);
  const north = pinDiagram(origin, [{ ...pin, center: { latitude: 0.01, longitude: 0 } }]);
  assert.equal(north[0].y, -0.5);
});
