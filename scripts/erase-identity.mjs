// Operator job. The account subject must have a matching committed deletion
// request for this exact issuer. Never look up or delete by username/email.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { adminAPI, issuer as labIssuer, sql as labQuery } from './lab-access.mjs';

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const digest = /^[a-f0-9]{64}$/;
const realmURL = /^https:\/\/[a-zA-Z0-9.-]+(:\d+)?(\/[a-zA-Z0-9_-]+)*\/realms\/capsules$/;

async function removeUser(admin, subject) {
  assert.ok(uuid.test(subject), 'Expected a Keycloak UUID');
  assert.ok((await admin('')).realm === 'capsules', 'Wrong realm');
  const path = '/users/' + subject;
  const exists = async () => {
    const user = await admin(path, 'GET', undefined, [200, 404]);
    if (user === 404) return false;
    assert.ok(user.id === subject, 'Wrong identity');
    return true;
  };
  if (await exists()) {
    await admin(path, 'DELETE', undefined, [204]);
    assert.ok(!(await exists()), 'Identity still present');
  }
}

// A proxy serving 404 at /admin is not proof of erasure. Only accept
// Keycloak's specific user-not-found response on a verified realm.
export async function removeFromRealm(admin, subject, accessToken, call = fetch) {
  assert.ok(realmURL.test(admin) && admin.endsWith('/admin/realms/capsules'));
  await removeUser(async (suffix, method = 'GET', _, expected = [200]) => {
    const result = await call(admin + suffix, {
      method, redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: { Authorization: 'Bearer ' + accessToken, Accept: 'application/json' },
    });
    assert.ok(expected.includes(result.status), 'Unexpected Keycloak status');
    if (result.status === 404) {
      assert.ok((await result.json()).error === 'User not found', 'Unconfirmed identity status');
    }
    if (result.status !== 200) return result.status;
    const data = await result.json();
    assert.ok(data && typeof data === 'object', 'Invalid Keycloak response');
    return data;
  }, subject);
}

function psql(input) {
  return execFileSync('psql', ['-XqAtw', '-v', 'ON_ERROR_STOP=1', '-f', '-'], {
    input: input + ';\n', encoding: 'utf8', stdio: 'pipe', timeout: 15000, windowsHide: true,
    env: { ...process.env, ERASURE_CLIENT_SECRET: undefined },
  }).trim();
}

async function eraseWithService(env, subject, call) {
  const { OIDC_ISSUER: issuer, ERASURE_ADMIN_REALM: admin,
    ERASURE_CLIENT_ID: client_id, ERASURE_CLIENT_SECRET: client_secret } = env;
  // A second deployment can have the same realm name. Bind its internal
  // admin host to the public issuer before sending it any credentials.
  const internalIssuer = admin.replace(/\/admin\/realms\/capsules$/, '/realms/capsules');
  if (internalIssuer !== issuer) {
    const discovery = await call(internalIssuer + '/.well-known/openid-configuration', {
      redirect: 'error', signal: AbortSignal.timeout(10000),
    });
    assert.ok(discovery.status === 200 && (await discovery.json()).issuer === issuer, 'Wrong issuer');
  }
  const auth = await call(issuer + '/protocol/openid-connect/token', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({ client_id, client_secret, grant_type: 'client_credentials' }),
  });
  assert.ok(auth.status === 200, 'Service identity unavailable');
  const { access_token } = await auth.json();
  assert.ok(typeof access_token === 'string' && access_token.length);
  await removeFromRealm(admin, subject, access_token, call);
}

function fingerprint(issuer, subject) {
  return createHash('sha256').update(issuer + '\x1f' + subject).digest('hex');
}

export function erasureQueue(lab, { env = process.env, query = lab ? labQuery : psql, call = fetch } = {}) {
  const issuer = lab ? labIssuer : env.OIDC_ISSUER;
  if (!lab) {
    assert.ok(env.PGSERVICE && realmURL.test(issuer) && env.ERASURE_CLIENT_ID && env.ERASURE_CLIENT_SECRET);
    assert.ok(realmURL.test(env.ERASURE_ADMIN_REALM) && env.ERASURE_ADMIN_REALM.endsWith('/admin/realms/capsules'));
  }
  // Only the allowlisted issuer, hex digests and bounded integers enter SQL.
  // Keep raw subjects out of process arguments, statements and queue reports.
  const pending = `completed_at IS NULL AND subject IS NOT NULL
    AND fingerprint=sha256(convert_to('${issuer}' || chr(31) || subject,'UTF8'))`;

  function list(limit, cursor = '') {
    assert.ok(Number.isInteger(limit) && limit >= 1 && limit <= 100);
    assert.ok(cursor === '' || digest.test(cursor));
    // Rotate past failures so a stuck item cannot monopolize the next batch.
    const data = JSON.parse(query(`WITH pending AS (
      SELECT fingerprint, requested_at FROM deleted_accounts WHERE ${pending}
    ) SELECT json_build_object('pending', count(*),
      'oldest_seconds', greatest(0, extract(epoch FROM clock_timestamp()-min(requested_at))::bigint),
      'keys', ARRAY(SELECT encode(fingerprint,'hex') FROM pending
        ORDER BY fingerprint <= decode('${cursor}','hex'), fingerprint LIMIT ${limit}))
      FROM pending`));
    assert.ok(Number.isSafeInteger(data.pending) && data.pending >= 0);
    assert.ok(Number.isSafeInteger(data.oldest_seconds) && data.oldest_seconds >= 0);
    assert.ok(Array.isArray(data.keys) && data.keys.length === Math.min(limit, data.pending)
      && data.keys.every(key => typeof key === 'string' && digest.test(key)));
    return data;
  }

  async function erase(key) {
    assert.ok(digest.test(key));
    const match = `${pending} AND fingerprint=decode('${key}','hex')`;
    const row = query(`SELECT to_json(subject) FROM deleted_accounts WHERE ${match}`);
    if (!row) return false;
    const subject = JSON.parse(row);
    assert.ok(typeof subject === 'string' && uuid.test(subject) && fingerprint(issuer, subject) === key);
    if (lab) await removeUser(await adminAPI(), subject);
    else await eraseWithService(env, subject, call);
    const changed = query(`WITH done AS (
      UPDATE deleted_accounts SET subject=NULL, completed_at=clock_timestamp()
      WHERE ${match} RETURNING 1
    ) SELECT count(*) FROM done`);
    assert.ok(changed === '0' || changed === '1');
    return changed === '1';
  }

  return { list, erase };
}

export async function eraseIdentity(subject, lab) {
  assert.ok(uuid.test(subject), 'Expected a Keycloak UUID');
  const key = fingerprint(lab ? labIssuer : process.env.OIDC_ISSUER, subject);
  return erasureQueue(lab).erase(key);
}

if (import.meta.main) {
  try {
    const [subject, flag, ...rest] = process.argv.slice(2);
    assert.ok(!rest.length && (flag === undefined || flag === '--lab'));
    const done = await eraseIdentity(subject, flag === '--lab');
    console.log(done ? 'Identity erased and confirmed.' : 'No matching pending deletion. No changes.');
  } catch {
    console.error('Identity erasure could not be confirmed.');
    process.exitCode = 1;
  }
}
