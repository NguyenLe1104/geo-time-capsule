// Local Compose only. No user-provided endpoints or production credentials.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { login, request } from './smoke.mjs';

const isolated = process.env.COMPOSE_PROJECT_NAME === 'geo-load51';
const project = isolated ? 'geo-load51' : 'geo-time-capsule';
const apiURL = isolated ? 'http://127.0.0.1:28082' : 'http://127.0.0.1:18080';
export function compose(...args) {
  return execFileSync('docker', ['compose', '-p', project, ...(isolated ? ['-f', 'compose.yaml', '-f', 'compose.load.yaml'] : []), ...args], { encoding: 'utf8', stdio: 'pipe', timeout: 30000 }).trim();
}

export function sql(query) {
  return compose('exec', '-T', 'postgres', 'psql', '-U', 'capsule', '-d', 'capsule', '-XAt', '-v', 'ON_ERROR_STOP=1', '-c', query);
}

export const labURL = isolated ? 'http://127.0.0.1:28081' : 'http://127.0.0.1:18081';
export const issuer = isolated ? labURL + '/realms/capsules' : 'http://localhost:18081/realms/capsules';
export async function adminAPI() {
  assert.equal(process.env.CAPSULE_SMOKE_API ?? 'http://127.0.0.1:18080', apiURL);
  assert.equal(process.env.CAPSULE_SMOKE_ISSUER ?? 'http://localhost:18081/realms/capsules', issuer);
  if (isolated) {
    assert.equal(compose('port', 'keycloak', '8080'), '127.0.0.1:28081');
    assert.equal(compose('port', 'api', '8080'), '127.0.0.1:28082');
  }
  const password = compose('exec', '-T', 'keycloak', 'printenv', 'KC_BOOTSTRAP_ADMIN_PASSWORD');
  const auth = await fetch(labURL + '/realms/master/protocol/openid-connect/token', {
    method: 'POST', redirect: 'error',
    body: new URLSearchParams({ username: 'admin', password, grant_type: 'password', client_id: 'admin-cli' }),
  });
  assert.equal(auth.status, 200, 'lab administrator');
  const token = (await auth.json()).access_token;
  return async (path, method = 'GET', data, expected = [200, 201, 204]) => {
    const result = await fetch(labURL + '/admin/realms/capsules' + path, {
      method, redirect: 'error',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    assert.ok(expected.includes(result.status), 'local realm operation returned ' + result.status);
    if (result.status === 404 && method === 'GET' && /^\/users\/[a-f0-9-]{36}$/.test(path)) {
      assert.ok((await result.json()).error === 'User not found', 'Unconfirmed identity status');
    }
    return result.status === 200 ? result.json() : result.status;
  };
}

export async function setupLab() {
  assert.ok(!isolated, 'Use the disposable realm as imported');
  const admin = await adminAPI();
  await admin('', 'PUT', {
    registrationAllowed: true, verifyEmail: true, resetPasswordAllowed: true, bruteForceProtected: true,
    loginWithEmailAllowed: true, duplicateEmailsAllowed: false, loginTheme: 'geo', emailTheme: 'geo',
    internationalizationEnabled: true, supportedLocales: ['vi'], defaultLocale: 'vi',
    smtpServer: { host: 'mailpit', port: '1025', from: 'accounts@example.test' },
  });
  const clientId = 'capsule-web-deletion';
  const [existing] = await admin('/clients?clientId=' + clientId);
  const client = {
    clientId, protocol: 'openid-connect', publicClient: true, standardFlowEnabled: true,
    directAccessGrantsEnabled: false, implicitFlowEnabled: false,
    redirectUris: ['http://localhost:18080/delete-account','http://127.0.0.1:18080/delete-account'],
    webOrigins: ['http://localhost:18080','http://127.0.0.1:18080'],
    attributes: { 'pkce.code.challenge.method': 'S256' },
    protocolMappers: [{
      name: 'capsule-api audience', protocol: 'openid-connect', protocolMapper: 'oidc-audience-mapper',
      config: { 'included.client.audience': 'capsule-api', 'access.token.claim': 'true', 'id.token.claim': 'false' },
    }],
  };
  if (!existing) await admin('/clients', 'POST', client);
  const profile = await admin('/users/profile');
  // The mobile profile has a separate display name. Do not collect legal names at signup.
  for (const field of profile.attributes.filter(field => ['firstName', 'lastName'].includes(field.name))) {
    delete field.required;
    field.permissions = { view: ['admin'], edit: ['admin'] };
  }
  const username = profile.attributes.find((a) => a.name === 'username');
  username.annotations = { ...username.annotations, inputHelperTextAfter: '${geoUsernameHint}' };
  username.validations.pattern = { pattern: '^[a-zA-Z0-9][a-zA-Z0-9_.-]{2,63}$', 'error-message': 'error-geo-username' };
  await admin('/users/profile', 'PUT', profile);
  const realm = await admin('');
  assert.ok(realm.verifyEmail && realm.registrationAllowed && realm.resetPasswordAllowed && realm.loginWithEmailAllowed);
  console.log('Lab registration, verified email and reset enabled. Mailpit on loopback port 18025.');
}

export async function fixture(prefix, moderator = false) {
  const admin = await adminAPI();
  const username = prefix + randomBytes(5).toString('hex');
  const password = randomBytes(24).toString('base64url');
  await admin('/users', 'POST', {
    username, firstName: 'Lab', lastName: 'Review', email: username + '@example.test',
    enabled: true, emailVerified: true, credentials: [{ type: 'password', value: password, temporary: false }],
  });
  const [user] = await admin('/users?exact=true&username=' + username);
  if (moderator) {
    await admin('/roles', 'POST', { name: 'capsule-moderator' }, [201, 409]);
    const role = await admin('/roles/capsule-moderator');
    await admin('/users/' + user.id + '/role-mappings/realm', 'POST', [role]);
  }
  const token = await login(username, password);
  const { id } = await request(token, '/v1/me');
  return { username, password, id, subject: user.id, token };
}

if (process.argv[1]?.endsWith('lab-access.mjs')) {
  await setupLab();
  if (process.argv.includes('--review')) {
    const users = [];
    for (const prefix of ['sender', 'receiver']) {
      const { username, password } = await fixture('review' + prefix);
      users.push('REVIEW_' + prefix.toUpperCase() + '=' + username, 'PASSWORD_' + prefix.toUpperCase() + '=' + password);
    }
    writeFileSync('.env.review.local', users.join('\n') + '\n', { flag: 'wx', mode: 0o600 });
    console.log('Two non-privileged accounts tested. Credentials in ignored .env.review.local.');
  }
}
