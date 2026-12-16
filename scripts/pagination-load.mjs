// Run only on a disposable Compose lab. The random title scopes every cleanup.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { login, request } from './smoke.mjs';

const api = process.env.CAPSULE_SMOKE_API ?? 'http://127.0.0.1:18080';
assert.match(api, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.equal(process.argv[2], '--isolated-lab');
const checkOnly = process.argv.includes('--check');
const token = await login('charlie');
const { id: owner } = await request(token, '/v1/me');
assert.match(owner, /^[0-9a-f-]{36}$/);
const marker = 'perf-' + randomUUID();
const sql = input => execFileSync('docker', ['compose', 'exec', '-T', 'postgres', 'psql',
  '-U', 'capsule', '-d', 'capsule', '-XqAt', '-v', 'ON_ERROR_STOP=1'], { input, encoding: 'utf8' });
const routes = ['inbox', 'sent', 'invitations', 'journeys'];
const id = row => row.capsule_id ?? row.id;
function seed(count, prepend = false) {
  // Deliberately tie all timestamps, then insert a new row ahead of the cursor.
  const created = prepend ? '2081-01-01' : '2080-01-01';
  const unlock = prepend ? '2000-01-01' : '2001-01-01';
  sql(`BEGIN;
    WITH boxes AS (
      INSERT INTO capsules(id,owner_id,recipient_id,title,message,visibility,discovery_mode,center,radius_m,unlock_at,sealed_at,time_reached_at)
      SELECT gen_random_uuid(),'${owner}','${owner}','${marker}','fixture','private','pin',
        ST_SetSRID(ST_Point(0,0),4326),100,'${unlock}',CASE WHEN n<=${count} THEN '${created}'::timestamptz END,now()
      FROM generate_series(1,${count * 2}) n RETURNING id,sealed_at
    )
    INSERT INTO capsule_invitations(capsule_id,code_hash,created_at,expires_at)
    SELECT id,sha256(uuid_send(id)),'${created}','2090-01-01' FROM boxes WHERE sealed_at IS NULL;
    INSERT INTO journeys(id,owner_id,kind,title,unlock_at,steps,request_hash,created_at)
    SELECT gen_random_uuid(),'${owner}','group','${marker}','${unlock}',1,sha256(uuid_send(gen_random_uuid())),'${created}'
    FROM generate_series(1,${count});
    COMMIT;
    ANALYZE capsules; ANALYZE capsule_invitations; ANALYZE journeys;`);
}
function clear() {
  const own = `owner_id='${owner}' AND title='${marker}'`;
  sql(`BEGIN;
    DELETE FROM capsule_invitations WHERE capsule_id IN (SELECT id FROM capsules WHERE ${own});
    DELETE FROM capsules WHERE ${own};
    DELETE FROM journeys WHERE ${own};
    COMMIT;`);
}

async function measure(path, expected, size) {
  const get = async () => {
    const response = await fetch(api + path, { headers: { Authorization: 'Bearer ' + token } });
    assert.equal(response.status, 200);
    return response.text();
  };
  const raw = await get();
  global.gc?.();
  const heap = process.memoryUsage().heapUsed;
  const parsed = JSON.parse(raw);
  const parseHeap = process.memoryUsage().heapUsed - heap;
  const items = parsed.items ?? parsed;
  assert.equal(items.filter(row => row.title === marker).length, expected);
  if (checkOnly) return parsed;
  const samples = [];
  for (let i = 0; i < 20; i++) {
    const start = performance.now();
    JSON.parse(await get());
    samples.push(performance.now() - start);
  }
  samples.sort((a, b) => a - b);
  console.log(JSON.stringify({ size, path, rows: items.length, bytes: Buffer.byteLength(raw),
    parseHeapBytes: parseHeap, p95ms: Math.round(samples[18] * 10) / 10 }));
  return parsed;
}

for (const size of checkOnly ? [100] : [100, 10000]) {
  try {
    seed(size);
    const checks = [];
    for (const name of routes) {
      const path = '/v1/' + name;
      const original = await measure(path, size, size);
      const page = await measure(path + '?limit=25', 25, size);
      assert.deepEqual(page.items.map(id), original.slice(0, 25).map(id));
      assert.ok(page.next_cursor);
      checks.push({ path, cursor: page.next_cursor, expected: original.slice(25, 50).map(id) });
    }
    seed(1, true);
    for (const { path, cursor, expected } of checks) {
      const second = await request(token, path + '?limit=25&cursor=' + encodeURIComponent(cursor));
      assert.deepEqual(second.items.map(id), expected, path + ' ties and concurrent insert');
    }
    console.log('Cursor checks passed for four lists with ' + size + ' timestamp ties and an intervening insert.');
  } finally {
    clear();
  }
}
