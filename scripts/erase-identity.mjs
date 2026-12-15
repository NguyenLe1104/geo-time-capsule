// Operator job. The account subject must have a matching committed deletion
// request for this exact issuer. Never look up or delete by username/email.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { adminAPI, issuer as labIssuer, sql as labQuery } from './lab-access.mjs';

export async function eraseIdentity(subject, lab) {
  assert.ok(/^[a-f0-9-]{36}$/.test(subject), 'Expected a Keycloak UUID');
  const issuer = lab ? labIssuer : process.env.OIDC_ISSUER;
  assert.ok(lab || (process.env.PGSERVICE && /^https:\/\/[a-zA-Z0-9.-]+(:\d+)?(\/[a-zA-Z0-9_-]+)*\/realms\/capsules$/.test(issuer)));
  const query = lab ? labQuery : (statement) => execFileSync('psql', ['-XAt', '-v', 'ON_ERROR_STOP=1', '-c', statement], { encoding: 'utf8' }).trim();
  const match = "fingerprint=sha256(convert_to('" + issuer + "' || chr(31) || '" + subject + "','UTF8')) AND subject='" + subject + "'";
  if (query('SELECT count(*) FROM deleted_accounts WHERE ' + match) !== '1') return false;
  if (lab) {
    const admin = await adminAPI();
    await admin('/users/' + subject, 'DELETE', undefined, [204, 404]);
    await admin('/users/' + subject, 'GET', undefined, [404]);
  } else {
    const { ERASURE_CLIENT_ID: client_id, ERASURE_CLIENT_SECRET: client_secret } = process.env;
    assert.ok(client_id && client_secret);
    const auth = await fetch(issuer + '/protocol/openid-connect/token', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({ client_id, client_secret, grant_type: 'client_credentials' }),
    });
    assert.equal(auth.status, 200, 'Service identity unavailable');
    const { access_token } = await auth.json();
    const endpoint = issuer.replace('/realms/capsules', '/admin/realms/capsules/users/') + subject;
    const call = (method) => fetch(endpoint, {
      method, redirect: 'error', signal: AbortSignal.timeout(10000), headers: { Authorization: 'Bearer ' + access_token },
    });
    assert.ok([204, 404].includes((await call('DELETE')).status));
    assert.equal((await call('GET')).status, 404);
  }
  query('UPDATE deleted_accounts SET subject=NULL,completed_at=clock_timestamp() WHERE ' + match);
  return true;
}

if (process.argv[1]?.endsWith('erase-identity.mjs')) {
  const done = await eraseIdentity(process.argv[2], process.argv.includes('--lab'));
  console.log(done ? 'Identity erased and confirmed.' : 'No matching pending deletion. No changes.');
}
