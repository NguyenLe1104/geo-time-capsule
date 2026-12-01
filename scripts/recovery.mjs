import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { login, request } from './smoke.mjs';

function compose(...args) {
  return execFileSync('docker', ['compose', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
}

async function until(check, description) {
  for (let i = 0; i < 60; i++) {
    if (await check()) return;
    await delay(1000);
  }
  assert.fail('Timed out waiting for ' + description);
}

const alice = await login('alice');
const center = { latitude: 16.061, longitude: 108.227 };
const id = randomUUID();
const path = '/v1/capsules/' + id;
const draft = {
  id, title: 'Worker recovery', message: 'Database clock unlock', visibility: 'public',
  discovery_mode: 'pin', center, radius_m: 100,
};

try {
  compose('stop', 'worker');
  const unlockAt = new Date(Date.now() + 4_000).toISOString();
  await request(alice, '/v1/capsules', { ...draft, unlock_at: unlockAt }, 201);
  await request(alice, path + '/publish', {});
  await delay(Math.max(0, Date.parse(unlockAt) - Date.now() + 300));
  await request(alice, path + '/unlock', { ...center, observed_at: new Date().toISOString(), accuracy_m: 5 });
  await request(alice, path + '/content');
  const passport = await request(alice, '/v1/passport');
  assert.ok(!passport.some((entry) => entry.capsule_id === id), 'worker should still be paused');
} finally {
  compose('start', 'worker');
}

await until(async () => (await request(alice, '/v1/passport')).some((entry) => entry.capsule_id === id), 'worker replay');
const counts = compose('exec', '-T', 'postgres', 'psql', '-U', 'capsule', '-d', 'capsule', '-At', '-c',
  "SELECT kind || '=' || count(*) FROM outbox WHERE capsule_id='" + id + "' GROUP BY kind ORDER BY kind");
assert.deepEqual(counts.split('\n').map((line) => line.trim()),
  ['capsule.published=1', 'capsule.time_reached=1', 'capsule.unlocked=1']);

try {
  compose('stop', 'redis-geo');
  const cards = await request(alice, '/v1/discovery/nearby', center);
  assert.ok(cards.some((card) => card.id === id), 'PostGIS fallback should still return the capsule');
} finally {
  compose('start', 'redis-geo');
}
const delayedID = randomUUID();
const publishedQuery = "SELECT (published_at IS NOT NULL)::int FROM outbox WHERE kind='capsule.published' AND capsule_id='" + delayedID + "'";
const published = () => compose('exec', '-T', 'postgres', 'psql', '-U', 'capsule', '-d', 'capsule', '-At', '-c', publishedQuery);
try {
  compose('stop', 'kafka');
  await request(alice, '/v1/capsules', {
    ...draft, id: delayedID, unlock_at: new Date(Date.now() + 60_000).toISOString(),
  }, 201);
  await request(alice, '/v1/capsules/' + delayedID + '/publish', {});
  assert.equal(published(), '0', 'publish is committed even while Kafka is offline');
} finally {
  compose('start', 'kafka');
}
await until(() => published() === '1', 'Kafka outbox delivery after restart');
console.log('Recovery passed for a stopped worker, idempotent due event, Kafka restart and Redis GEO fallback.');
