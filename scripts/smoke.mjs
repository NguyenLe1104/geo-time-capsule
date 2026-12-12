import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

const api = process.env.CAPSULE_SMOKE_API ?? 'http://127.0.0.1:18080';
const issuer = process.env.CAPSULE_SMOKE_ISSUER ?? 'http://localhost:18081/realms/capsules';
const redirect = 'com.geotimecapsule.app://oauthredirect';

export async function login(username) {
  const client = 'capsule-mobile';
  const verifier = randomBytes(48).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const state = randomUUID();
  const discovery = await fetch(issuer + '/.well-known/openid-configuration').then((r) => r.json());
  const options = new URLSearchParams({
    client_id: client, redirect_uri: redirect, response_type: 'code',
    scope: 'openid profile', code_challenge_method: 'S256', code_challenge: challenge, state,
  });
  const start = await fetch(discovery.authorization_endpoint + '?' + options);
  assert.equal(start.status, 200);
  const page = await start.text();
  const action = page.match(/id="kc-form-login"[^>]*action="([^"]+)"/)?.[1];
  assert.ok(action, 'Keycloak login form');
  const cookies = start.headers.getSetCookie().map((cookie) => cookie.split(';', 1)[0]).join('; ');
  const auth = await fetch(action.replaceAll('&amp;', '&'), {
    method: 'POST', redirect: 'manual', headers: { cookie: cookies },
    body: new URLSearchParams({ username, password: 'capsule-demo' }),
  });
  assert.equal(auth.status, 302, 'Keycloak login redirect for ' + username);
  const callback = new URL(auth.headers.get('location'));
  assert.equal(callback.searchParams.get('state'), state);
  const code = callback.searchParams.get('code');
  assert.ok(code);
  const token = await fetch(discovery.token_endpoint, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'authorization_code', client_id: client, code,
      redirect_uri: redirect, code_verifier: verifier,
    }),
  });
  assert.equal(token.status, 200, 'Keycloak PKCE code exchange');
  return (await token.json()).access_token;
}

export async function request(token, path, body, expected = 200) {
  const result = await fetch(api + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...(token && { Authorization: 'Bearer ' + token }),
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await result.json();
  assert.equal(result.status, expected, path + ' ' + JSON.stringify(payload));
  return payload;
}

async function waitFor(operation, description) {
  for (let attempt = 0; attempt < 45; attempt++) {
    if (await operation()) return;
    await delay(1000);
  }
  assert.fail('Timed out waiting for ' + description);
}

function assertInboxItem(items, draft, status) {
  const item = items.find(({ capsule_id }) => capsule_id === draft.id);
  assert.ok(item, 'Inbox is missing capsule ' + draft.id);
  assert.deepEqual({ ...item, unlock_at: Date.parse(item.unlock_at) }, {
    capsule_id: draft.id, title: draft.title, unlock_at: Date.parse(draft.unlock_at), status,
  });
}

export async function smoke() {
  await request(null, '/readyz');
  await request(null, '/v1/me', undefined, 401);
  await request(null, '/v1/inbox', undefined, 401);
  const [alice, bob, charlie] = await Promise.all(['alice', 'bob', 'charlie'].map(login));
  const profiles = await Promise.all([alice, bob, charlie].map((token) => request(token, '/v1/me')));
  assert.deepEqual(profiles.map(({ username }) => username), ['alice', 'bob', 'charlie']);

  const center = { latitude: 16.06, longitude: 108.22 };
  const id = randomUUID();
  const path = '/v1/capsules/' + id;
  const draft = {
    id, title: 'Smoke capsule', message: 'Sealed message', center,
    radius_m: 100, visibility: 'private', recipient_id: profiles[1].id,
    discovery_mode: 'radar', unlock_at: new Date(Date.now() + 6000).toISOString(),
  };
  const sample = (point = center) => ({ ...point, observed_at: new Date().toISOString(), accuracy_m: 5 });
  await request(alice, '/v1/capsules', { ...draft, center: {} }, 400);
  await request(alice, '/v1/capsules', draft, 201);
  const ticket = await request(alice, path + '/uploads', { kind: 'photo' });
  const jpegMarker = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
  async function upload(bytes) {
    const form = new FormData();
    Object.entries(ticket.fields).forEach(([key, value]) => form.append(key, value));
    form.append('file', new Blob([bytes], { type: 'image/jpeg' }), 'fixture.jpg');
    const result = await fetch(ticket.url, { method: 'POST', body: form });
    assert.ok(result.ok, 'MinIO presigned POST ' + (result.ok ? '' : await result.text()));
  }
  await upload(jpegMarker);
  await request(alice, path + '/publish', {});
  assert.equal((await request(bob, path + '/unlock', sample(), 409)).error, 'too_early');
  await request(charlie, path + '/content', undefined, 404);
  await request(bob, path + '/content', undefined, 403);
  const bobCards = await request(bob, '/v1/discovery/nearby', center);
  const hidden = bobCards.find((card) => card.id === id);
  assert.equal(hidden?.discovery_mode, 'radar');
  assert.equal('center' in hidden, false);
  await request(bob, path + '/radar', center);
  assert.equal((await request(charlie, '/v1/discovery/nearby', center)).some((card) => card.id === id), false);
  await upload(Buffer.from([...jpegMarker, 1]));

  const farPoint = { ...center, latitude: center.latitude + 0.03 };
  const distantCards = await request(bob, '/v1/discovery/nearby', farPoint);
  assert.equal(distantCards.some((card) => card.id === id), false);

  const bobDraft = { ...draft, id: randomUUID(), unlock_at: new Date(Date.now() + 3_600_000).toISOString() };
  const charlieCapsule = { ...bobDraft, id: randomUUID(), recipient_id: profiles[2].id };
  await request(alice, '/v1/capsules', bobDraft, 201);
  await request(alice, '/v1/capsules', charlieCapsule, 201);
  await request(alice, '/v1/capsules/' + charlieCapsule.id + '/publish', {});

  const bobInbox = await request(bob, '/v1/inbox');
  assert.ok(bobInbox.some((item) => item.capsule_id === id), 'Bob can list his capsule from outside discovery range');
  assert.equal(bobInbox.some((item) => item.capsule_id === bobDraft.id || item.capsule_id === charlieCapsule.id), false);
  const charlieInbox = await request(charlie, '/v1/inbox');
  assertInboxItem(charlieInbox, charlieCapsule, 'not_due');
  assert.equal(charlieInbox.some((item) => item.capsule_id === id), false);
  await request(alice, '/v1/capsules/' + bobDraft.id + '/publish', {});
  assertInboxItem(await request(bob, '/v1/inbox'), bobDraft, 'not_due');

  await delay(Math.max(0, Date.parse(draft.unlock_at) - Date.now() + 200));
  assertInboxItem(await request(bob, '/v1/inbox'), draft, 'due');
  await request(bob, path + '/unlock', { accuracy_m: 5, observed_at: new Date().toISOString() }, 400);
  assert.equal((await request(bob, path + '/unlock', sample({ ...center, latitude: center.latitude + 0.01 }), 422)).error, 'outside_radius');
  const opened = await Promise.all(Array.from({ length: 12 }, () => request(bob, path + '/unlock', sample())));
  assert.equal(new Set(opened.map(({ unlocked_at }) => unlocked_at)).size, 1);
  assertInboxItem(await request(bob, '/v1/inbox'), draft, 'opened');
  const content = await request(bob, path + '/content');
  assert.equal(content.message, draft.message);
  assert.equal(new URL(content.photo_url).searchParams.get('X-Amz-Expires'), '60');
  const media = await fetch(content.photo_url);
  assert.equal(media.status, 200);
  assert.deepEqual(Buffer.from(await media.arrayBuffer()), jpegMarker);
  await waitFor(async () => (await request(bob, '/v1/passport')).some((entry) => entry.capsule_id === id), 'passport projection');
  console.log('Compose smoke passed for Keycloak PKCE, private radar and inbox, media version pinning, time and GPS locks, concurrent unlock, and Kafka passport.');
}

if (process.argv[1]?.endsWith('smoke.mjs')) await smoke();
