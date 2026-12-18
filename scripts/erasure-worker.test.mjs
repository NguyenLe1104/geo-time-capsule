import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { erasureQueue } from './erase-identity.mjs';
import { options, run } from './erasure-worker.mjs';

const subject = 'c54d4955-8bc4-41be-89cc-880299c3a1e0';
const issuer = 'https://login.example.test/realms/capsules';
const admin = 'https://internal.example.test/admin/realms/capsules';
const env = { PGSERVICE: 'fixture', OIDC_ISSUER: issuer, ERASURE_ADMIN_REALM: admin,
  ERASURE_CLIENT_ID: 'client', ERASURE_CLIENT_SECRET: 'fake-only' };
const key = createHash('sha256').update(issuer + '\x1f' + subject).digest('hex');
const batch = { pending: 1, oldest_seconds: 12, keys: [key] };
const once = { once: true, limit: 1 };

test('require explicit mode, bounded sizes and the disposable lab only', () => {
  const lab = { COMPOSE_PROJECT_NAME: 'geo-load51', CAPSULE_SMOKE_API: 'http://127.0.0.1:28082',
    CAPSULE_SMOKE_ISSUER: 'http://127.0.0.1:28081/realms/capsules' };
  const args = ['--once', '--isolated-lab'];
  assert.deepEqual(options(args, lab), { lab: true, once: true, limit: 10 });
  assert.deepEqual(options(['--watch'], { ERASURE_BATCH_SIZE: '100' }), { lab: false, once: false, limit: 100 });
  for (const name of Object.keys(lab)) assert.throws(() => options(args, { ...lab, [name]: 'other' }));
  assert.throws(() => options(args, { ...lab, ...env }));
  for (const size of ['0', '101', '1.5', '1e1', '1;']) {
    assert.throws(() => options(args, { ...lab, ERASURE_BATCH_SIZE: size }));
  }
  for (const invalid of [[], ['--lab'], ['--once', '--lab'], ['--once', subject], [...args, subject]]) {
    assert.throws(() => options(invalid, lab));
  }
  for (const override of [{ PGSERVICE: '' }, { OIDC_ISSUER: 'http://login.example.test/realms/capsules' },
    { ERASURE_ADMIN_REALM: issuer }, { ERASURE_CLIENT_SECRET: '' }]) {
    assert.throws(() => erasureQueue(false, { env: { ...env, ...override } }));
  }
});

test('recheck committed request, subject and issuer before accessing Keycloak', async () => {
  let calls = 0;
  for (const row of ['', JSON.stringify(subject.replace(/^c/, 'a')), JSON.stringify('../users')]) {
    const queue = erasureQueue(false, { env, query: () => row, call: () => { calls++; } });
    if (!row) assert.equal(await queue.erase(key), false);
    else await assert.rejects(queue.erase(key));
    await assert.rejects(queue.erase(subject));
  }
  assert.equal(calls, 0);
  const queue = erasureQueue(false, { env, query: () => JSON.stringify(subject), call: async () => {
    calls++;
    return Response.json({ issuer: 'https://other.example.test/realms/capsules' });
  } });
  await assert.rejects(queue.erase(key), /Wrong issuer/);
  assert.equal(calls, 1);
});

test('retry an interrupted completion without deleting twice or reporting identifiers', async () => {
  let pending = true, present = true, writes = 0, deletes = 0;
  const reports = [];
  function query(sql) {
    assert.ok(!sql.includes(subject) && sql.includes(issuer) && sql.includes('completed_at IS NULL'));
    if (sql.includes('json_build_object')) {
      assert.match(sql, /LIMIT 1\)/);
      return JSON.stringify(pending ? batch : { pending: 0, oldest_seconds: 0, keys: [] });
    }
    assert.ok(sql.includes(key));
    if (sql.startsWith('SELECT to_json(subject)')) return JSON.stringify(subject);
    assert.match(sql, /SET subject=NULL, completed_at=clock_timestamp/);
    assert.equal(present, false);
    if (++writes === 1) throw Error(subject);
    pending = false;
    return '1';
  }
  async function call(url, params) {
    assert.equal(params.redirect, 'error');
    if (url === 'https://internal.example.test/realms/capsules/.well-known/openid-configuration') {
      assert.ok(!params.headers && !params.body);
      return Response.json({ issuer });
    }
    if (url === issuer + '/protocol/openid-connect/token') {
      assert.equal(params.body.get('grant_type'), 'client_credentials');
      return Response.json({ access_token: 'fixture-token' });
    }
    assert.equal(params.headers.Authorization, 'Bearer fixture-token');
    if (url === admin) return Response.json({ realm: 'capsules' });
    assert.equal(url, admin + '/users/' + subject);
    if (params.method === 'DELETE') {
      deletes++;
      present = false;
      return new Response(null, { status: 204 });
    }
    return present ? Response.json({ id: subject }) : Response.json({ error: 'User not found' }, { status: 404 });
  }
  const queue = erasureQueue(false, { env, query, call });
  for (const code of [1, 0, 0]) assert.equal(await run(queue, once, report => reports.push(report)), code);
  assert.equal(writes, 2);
  assert.equal(deletes, 1);
  assert.deepEqual(reports, [
    { status: 'partial', pending: 1, oldest_seconds: 12, completed: 0, failed: 1, skipped: 0 },
    { status: 'ok', pending: 1, oldest_seconds: 12, completed: 1, failed: 0, skipped: 0 },
    { status: 'ok', pending: 0, oldest_seconds: 0, completed: 0, failed: 0, skipped: 0 },
  ]);
});

test('a malformed batch fails closed, even if only one key exceeds the limit', async () => {
  for (const row of ['bad json', JSON.stringify({ ...batch, keys: [subject] }),
    JSON.stringify({ ...batch, pending: 2, keys: [key, key] })]) {
    const queue = erasureQueue(false, { env, query: () => row });
    assert.equal(await run(queue, once, value => assert.deepEqual(value, { status: 'queue_unavailable' })), 2);
  }
});

test('watch rotates past failures, backs off on outage and resets on recovery', async () => {
  const cursors = [], reports = [], delays = [];
  const queue = {
    list(limit, cursor) {
      cursors.push([limit, cursor]);
      if (cursors.length === 2) throw Error(env.ERASURE_CLIENT_SECRET);
      return batch;
    },
    async erase() {
      if (cursors.length === 1) throw Error(subject);
      return false; // Another worker finished the row.
    },
  };
  await assert.rejects(run(queue, { once: false, limit: 1 }, value => reports.push(value), async delay => {
    if (delays.push(delay) === 3) throw Error('stop');
  }), /stop/);
  assert.deepEqual(delays, [60000, 120000, 30000]);
  assert.deepEqual(cursors, [[1, ''], [1, key], [1, key]]);
  assert.deepEqual(reports.map(value => value.status), ['partial', 'queue_unavailable', 'ok']);
  assert.equal(reports[2].skipped, 1);
  assert.deepEqual(reports[1], { status: 'queue_unavailable' });
});
