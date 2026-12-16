import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { login, request } from './smoke.mjs';

function compose(...args) {
  return execFileSync('docker', ['compose', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
}

// Restart just the paused service. Starting the full dependency tree also
// reruns migrations. On Windows the CLI can hang long after the service starts.
async function resume(service) {
  const args = ['up', '-d', '--no-deps', '--no-recreate', service];
  if (process.platform !== 'win32') {
    compose(...args);
    return;
  }
  const child = spawn('docker', ['compose', ...args], { stdio: 'ignore', windowsHide: true });
  child.unref();
  await until(() => {
    if (child.exitCode) throw new Error('Cannot restore ' + service);
    return compose('ps', '--services', '--status', 'running', service) === service;
  }, service + ' restart');
}

async function until(check, description) {
  for (let i = 0; i < 60; i++) {
    if (await check()) return;
    await delay(1000);
  }
  assert.fail('Timed out waiting for ' + description);
}

assert.match(process.env.CAPSULE_SMOKE_API ?? 'http://127.0.0.1:18080', /^http:\/\/127\.0\.0\.1:\d+$/);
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
  await resume('worker');
}

await until(async () => (await request(alice, '/v1/passport')).some((entry) => entry.capsule_id === id), 'worker replay');
const counts = () => compose('exec', '-T', 'postgres', 'psql', '-U', 'capsule', '-d', 'capsule', '-At', '-c',
  "SELECT kind || '=' || count(*) FROM outbox WHERE capsule_id='" + id + "' GROUP BY kind ORDER BY kind");
await until(() => counts().includes('capsule.time_reached=1'), 'due event');
assert.deepEqual(counts().split('\n').map((line) => line.trim()),
  ['capsule.published=1', 'capsule.time_reached=1', 'capsule.unlocked=1']);

try {
  compose('stop', 'redis-geo');
  const cards = await request(alice, '/v1/discovery/nearby', center);
  assert.ok(cards.some((card) => card.id === id), 'PostGIS fallback should still return the capsule');
} finally {
  await resume('redis-geo');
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
  await resume('kafka');
}
await until(() => published() === '1', 'Kafka outbox delivery after restart');
console.log('Recovery passed for a stopped worker, idempotent due event, Kafka restart and Redis GEO fallback.');

// Replay two publications with one key so both records reach the same partition.
// The first row has disappeared, the second has no other source of scheduling.
const missing = randomUUID();
const next = randomUUID();
const topic = 'capsule.events.v1';
const kafka = tool => ['exec', '-T', 'kafka', '/opt/kafka/bin/kafka-' + tool + '.sh', '--bootstrap-server', 'localhost:9092'];
function timerOffsets() {
  const rows = compose(...kafka('consumer-groups'), '--describe', '--group', 'capsule-timer');
  return rows.split(/\r?\n/).map(row => row.trim().split(/\s+/))
    .filter(cols => cols[0] === 'capsule-timer' && cols[1] === topic)
    .map(([, , partition, current, end]) => ({ partition, current: Number(current), end: Number(end) }));
}
const before = timerOffsets();
assert.ok(before.length > 0, 'timer partitions assigned');
const sql = query => compose('exec', '-T', 'postgres', 'psql', '-U', 'capsule', '-d', 'capsule', '-XqAt', '-v', 'ON_ERROR_STOP=1', '-c', query);
sql(`INSERT INTO capsules(id,owner_id,title,message,visibility,discovery_mode,center,radius_m,unlock_at,sealed_at)
  SELECT '${next}',owner_id,title,message,visibility,discovery_mode,center,radius_m,now()+interval '1 hour',now()
  FROM capsules WHERE id='${id}'`);
const records = [missing, next].map(capsule_id => next + '\t' + JSON.stringify({
  event_id: randomUUID(), type: 'capsule.published', capsule_id,
  occurred_at: new Date().toISOString(), version: 1,
}));
execFileSync('docker', ['compose', ...kafka('console-producer'), '--topic', topic, '--property', 'parse.key=true'],
  { input: records.join('\n') + '\n' });
const scheduled = box => compose('exec', '-T', 'redis-jobs', 'redis-cli', 'EXISTS', 'asynq:{default}:t:time-' + box);
await until(() => scheduled(next) === '1', 'the next valid timer after a missing capsule');
assert.equal(scheduled(missing), '0');
// Identify the exact offsets by the unique producer key. Other partitions
// can advance independently while the timer consumer is still retrying.
const matches = [];
for (const row of timerOffsets()) {
  const start = before.find(old => old.partition === row.partition)?.end;
  if (start === undefined || row.end - start < 2) continue;
  const records = compose(...kafka('console-consumer'), '--topic', topic,
    '--partition', row.partition, '--offset', String(start), '--max-messages', String(row.end - start),
    '--timeout-ms', '10000', '--formatter-property', 'print.offset=true',
    '--formatter-property', 'print.key=true', '--formatter-property', 'print.value=false');
  for (const line of records.split(/\r?\n/)) {
    const [offset, key] = line.split('\t');
    if (key === next) matches.push({ partition: row.partition, offset: Number(offset.slice('Offset:'.length)) });
  }
}
assert.equal(matches.length, 2);
assert.equal(matches[0].partition, matches[1].partition);
assert.ok(matches[0].offset < matches[1].offset);
await until(() => {
  const row = timerOffsets().find(item => item.partition === matches[1].partition);
  return row && row.current > matches[1].offset;
}, 'timer offsets committed through both events');
console.log('Timer passed: missing publication skipped, next job scheduled and Kafka offsets committed.');
