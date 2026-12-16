// Only run on an isolated Compose lab. Age only the tombstone created here.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { login, request } from './smoke.mjs';

assert.match(process.env.CAPSULE_SMOKE_API ?? 'http://127.0.0.1:18080', /^http:\/\/127\.0\.0\.1:\d+$/);
const compose = (...args) => execFileSync('docker', ['compose', 'exec', '-T', ...args], { encoding: 'utf8' }).trim();
const sql = query => compose('postgres', 'psql', '-U', 'capsule', '-d', 'capsule', '-XqAt', '-v', 'ON_ERROR_STOP=1', '-c', query);
async function until(check) {
  for (let i = 0; i < 25; i++) {
    if (check()) return;
    await delay(600);
  }
  assert.fail('timed out waiting for draft cleanup');
}

const alice = await login('alice');
const bob = await login('bob');
const id = randomUUID();
const path = '/v1/capsules/' + id;
const draft = {
  id, visibility: 'private', title: 'Disposable', message: 'Cleanup test', code: randomUUID(),
  center: { latitude: 0, longitude: 0 }, radius_m: 80,
  discovery_mode: 'pin', unlock_at: new Date(Date.now() + 3600000).toISOString(),
};
await request(alice, '/v1/invitations', draft, 201);
await request(bob, path + '/discard', {}, 404);
// A discard that precedes creation only fences off that owner's retries.
const otherID = randomUUID();
await request(bob, '/v1/capsules/' + otherID + '/discard', {});
await request(alice, '/v1/invitations', { ...draft, id: otherID, code: randomUUID() }, 201);
const invitedID = randomUUID();
await request(alice, '/v1/invitations', { ...draft, id: invitedID, code: randomUUID(), expected_username: 'bob' }, 201);
await request(alice, '/v1/capsules/' + invitedID + '/discard', {});
const ticket = await request(alice, path + '/uploads', { kind: 'photo' });
const key = sql("SELECT object_key FROM media WHERE capsule_id='" + id + "'");
assert.match(key, /^capsules\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/);
const present = () => compose('minio', 'sh', '-c',
  'if test -f "/data/capsules/$1/xl.meta"; then echo yes; else echo no; fi', 'qa', key) === 'yes';
async function upload() {
  const form = new FormData();
  for (const [name, value] of Object.entries(ticket.fields)) form.append(name, value);
  form.append('file', new Blob([Buffer.from([255,216,255,224])], { type: 'image/jpeg' }), 'fixture.jpg');
  const response = await fetch(ticket.url, { method: 'POST', body: form, redirect: 'error' });
  assert.ok(response.ok);
}
await upload();
await upload();
await request(alice, path + '/discard', {});
await request(alice, path + '/discard', {});
assert.ok(present());
assert.equal(sql(`SELECT count(*) FROM capsule_draft_discards d JOIN capsules c
  ON c.id=d.capsule_id AND c.owner_id=d.owner_id
  WHERE c.id='${id}' AND d.purge_after BETWEEN now()+interval '23 hours' AND now()+interval '24 hours'`), '1');
// Also simulate Bob's account deletion updating an invitation from Alice.
// Cleanup must not wait on either lock while holding Bob's tombstone.
const locker = spawn('docker', ['compose', 'exec', '-T', 'postgres', 'psql',
  '-U', 'capsule', '-d', 'capsule', '-XqAt', '-v', 'ON_ERROR_STOP=1'], { windowsHide: true });
try {
  const locked = once(locker.stdout, 'data', { signal: AbortSignal.timeout(15000) });
  locker.stdin.write(`BEGIN;
    UPDATE capsule_invitations SET revoked_at=clock_timestamp() WHERE capsule_id='${invitedID}';
    SELECT 1 FROM capsules WHERE id='${id}' FOR UPDATE;\n`);
  assert.equal(String((await locked)[0]).trim(), '1');
  sql(`UPDATE capsule_draft_discards SET purge_after=now()-interval '1 second' WHERE capsule_id IN ('${id}','${otherID}','${invitedID}')`);
  await until(() => sql(`SELECT count(*) FROM capsule_draft_discards WHERE capsule_id='${otherID}' AND purge_after IS NULL`) === '1');
  assert.equal(sql(`SELECT count(*) FROM capsule_draft_discards WHERE capsule_id IN ('${id}','${invitedID}') AND purge_after IS NOT NULL`), '2');
} finally {
  locker.stdin.end('ROLLBACK;\n');
}
await until(() => sql(`SELECT count(*) FROM media_erasure WHERE object_key='${key}' AND retry_at>requested_at+interval '9 minutes'`) === '1');
assert.equal(sql(`SELECT (SELECT count(*) FROM capsules WHERE id='${id}') +
  (SELECT count(*) FROM capsules WHERE id='${invitedID}') +
  (SELECT count(*) FROM capsule_invitations WHERE capsule_id='${id}') +
  (SELECT count(*) FROM media WHERE capsule_id='${id}')`), '0');
assert.ok(!present());
assert.equal(sql(`SELECT count(*) FROM capsules c JOIN capsule_invitations i ON i.capsule_id=c.id
  WHERE c.id='${otherID}'`), '1', 'must not purge another owner’s draft');
await request(alice, '/v1/capsules/' + otherID + '/discard', {});
await request(alice, '/v1/invitations', draft, 409);
await request(alice, path + '/discard', {});
// Simulate an upload already in flight. Advance the second sweep for this object only.
await upload();
assert.ok(present());
sql(`UPDATE media_erasure SET requested_at=now()-interval '11 minutes',retry_at=now() WHERE object_key='${key}'`);
await until(() => sql(`SELECT count(*) FROM media_erasure WHERE object_key='${key}'`) === '0');
assert.ok(!present());
assert.equal(sql(`SELECT count(*) FROM capsule_draft_discards WHERE capsule_id='${id}' AND purge_after IS NULL`), '1');
console.log('Discard passed: grace period, duplicate request, multiple versions, late upload and tombstone.');
