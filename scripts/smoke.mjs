import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';

const api = process.env.CAPSULE_SMOKE_API ?? 'http://127.0.0.1:18080';
const issuer = process.env.CAPSULE_SMOKE_ISSUER ?? 'http://localhost:18081/realms/capsules';
const redirect = 'com.geotimecapsule.app://oauthredirect';

export async function login(username, password = 'capsule-demo') {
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
    body: new URLSearchParams({ username, password }),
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
  const statuses = Array.isArray(expected) ? expected : [expected];
  assert.ok(statuses.includes(result.status), path + ' returned ' + result.status);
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

async function smokeInvitations(alice, bob, charlie, profiles, base) {
  const path = '/v1/invitations';
  const claim = (token, code, expected) => request(token, path + '/claim', { code }, expected);
  const invitations = (token) => request(token, path);
  const statusOf = async (id) => (await invitations(alice)).find((invite) => invite.capsule_id === id);
  const draft = () => ({ ...base, id: randomUUID(), recipient_id: undefined, title: 'Invitation smoke draft' });
  const create = (draft, code, fields = {}) => request(alice, path, { ...draft, code, ...fields }, 201);
  const step = (token, id, action, body = {}, expected) => request(token, `${path}/${id}/${action}`, body, expected);
  const inboxHas = async (token, id) => (await request(token, '/v1/inbox')).some((item) => item.capsule_id === id);

  await request(null, path, undefined, 401);
  await claim(null, randomUUID(), 401);
  await claim(alice, 'invalid-code', 400);
  const box = draft();
  const code = randomUUID();
  const fields = { expected_username: ' BoB ' };
  await create(box, code, fields);
  const pending = await statusOf(box.id);
  assert.equal(pending.status, 'pending');
  assert.equal(pending.expected_username, 'bob');
  assert.equal('code' in pending, false);
  await create(box, code, fields);
  assert.equal((await statusOf(box.id)).expires_at, pending.expires_at);
  await request(alice, path, { ...box, code: randomUUID(), ...fields }, 409);
  assert.equal((await invitations(bob)).some((invite) => invite.capsule_id === box.id), false);
  assert.equal((await step(charlie, box.id, 'revoke', {}, 404)).error, 'not_found');
  await claim(charlie, code, 404);
  await claim(alice, code, 404);
  await claim(bob, randomUUID(), 404);
  const legacyPublish = await request(alice, '/v1/capsules/' + box.id + '/publish', {}, 409);
  assert.equal(legacyPublish.error, 'invite_recipient_required');
  assert.equal(await inboxHas(bob, box.id), false);
  const receipts = await Promise.all(Array.from({ length: 5 }, () => claim(bob, code)));
  for (const receipt of receipts) assert.deepEqual(receipt, { published: false });
  assert.deepEqual((await statusOf(box.id)).claimant, profiles[1]);
  assert.equal(await inboxHas(bob, box.id), false);
  await request(bob, '/v1/capsules/' + box.id + '/content', undefined, 404);
  await step(charlie, box.id, 'publish', { recipient_id: profiles[1].id }, 404);
  assert.equal((await step(alice, box.id, 'publish', { recipient_id: profiles[2].id }, 409)).error, 'invite_recipient_required');
  await Promise.all(Array.from({ length: 3 }, () => step(alice, box.id, 'publish', { recipient_id: profiles[1].id })));
  assert.equal(await statusOf(box.id), undefined);
  assertInboxItem(await request(bob, '/v1/inbox'), box, 'not_due');
  assert.equal(await inboxHas(alice, box.id), false);
  assert.equal(await inboxHas(charlie, box.id), false);
  assert.deepEqual(await claim(bob, code), { published: true });
  await step(alice, box.id, 'revoke', {}, 409);

  const unbound = draft();
  const unboundCode = randomUUID();
  await create(unbound, unboundCode);
  const contenders = await Promise.all([bob, charlie].map((token) => claim(token, unboundCode, [200, 404])));
  assert.equal(contenders.filter((payload) => payload.published === false).length, 1);
  assert.equal(contenders.filter((payload) => payload.error === 'not_found').length, 1);
  const claimant = (await statusOf(unbound.id)).claimant;
  const claimantToken = claimant.id === profiles[1].id ? bob : charlie;
  await step(alice, unbound.id, 'renew', { code: randomUUID() }, 409);
  await step(alice, unbound.id, 'revoke');
  await step(alice, unbound.id, 'revoke');
  assert.equal((await statusOf(unbound.id)).status, 'revoked');
  assert.equal((await claim(claimantToken, unboundCode, 410)).error, 'invite_revoked');
  await step(alice, unbound.id, 'publish', { recipient_id: claimant.id }, 409);
  const renewed = randomUUID();
  await step(alice, unbound.id, 'renew', { code: renewed });
  await step(alice, unbound.id, 'renew', { code: renewed });
  await claim(claimantToken, unboundCode, 404);
  assert.deepEqual(await claim(claimantToken, renewed), { published: false });

  const future = draft();
  const futureCode = randomUUID();
  await create(future, futureCode, { expected_username: 'future-' + randomUUID(), expires_in_seconds: 1 });
  assert.equal(await inboxHas(bob, future.id), false);
  const expires = draft();
  const expiringCode = randomUUID();
  await create(expires, expiringCode, { expected_username: 'bob', expires_in_seconds: 1 });
  await delay(1250);
  assert.equal((await statusOf(future.id)).status, 'expired');
  assert.equal((await statusOf(expires.id)).status, 'expired');
  assert.equal((await claim(bob, expiringCode, 410)).error, 'invite_expired');

  assert.equal((await request(alice, '/v1/sent')).find((item) => item.capsule_id === box.id)?.invitation_status, 'claimed');
  await request(alice, '/v1/capsules/' + unbound.id + '/discard', {});
  await request(alice, '/v1/capsules/' + unbound.id + '/discard', {});
  assert.equal(await statusOf(unbound.id), undefined);
  await claim(claimantToken, renewed, 404);
  await step(alice, unbound.id, 'publish', { recipient_id: claimant.id }, 404);
}

async function smokeSentDrafts(alice, bob, base) {
  const box = { ...base, id: randomUUID(), title: 'Retry smoke capsule' };
  const path = '/v1/capsules/' + box.id;
  await request(null, '/v1/sent', undefined, 401);
  await request(alice, path + '/send-state', undefined, 404);
  await request(alice, '/v1/capsules', box, 201);
  assert.deepEqual(await request(alice, path + '/send-state'), { published: false, invited: false });
  await request(bob, path + '/send-state', undefined, 404);
  await request(bob, path + '/discard', {}, 404);
  assert.equal((await request(alice, '/v1/sent')).some((item) => item.capsule_id === box.id), false);

  let upstreamFailure;
  const proxy = createServer(async (_incoming, outgoing) => {
    try {
      await request(alice, path + '/publish', {});
    } catch (error) {
      upstreamFailure = error;
    } finally {
      outgoing.destroy();
    }
  });
  await new Promise((resolve, reject) => {
    proxy.once('error', reject);
    proxy.listen(0, '127.0.0.1', resolve);
  });
  try {
    await assert.rejects(fetch('http://127.0.0.1:' + proxy.address().port + '/publish', { method: 'POST' }));
    if (upstreamFailure) throw upstreamFailure;
  } finally {
    await new Promise((resolve) => proxy.close(resolve));
  }
  assert.deepEqual(await request(alice, path + '/send-state'), { published: true, invited: false });
  const entries = async () => (await request(alice, '/v1/sent')).filter((item) => item.capsule_id === box.id);
  const first = await entries();
  assert.equal(first.length, 1);
  assert.equal(first[0].recipient_username, 'bob');
  await request(alice, '/v1/capsules', box, 201);
  await request(alice, path + '/publish', {});
  assert.deepEqual(await entries(), first);
  assert.equal((await request(bob, '/v1/inbox')).filter((item) => item.capsule_id === box.id).length, 1);
  assert.equal((await request(bob, '/v1/sent')).some((item) => item.capsule_id === box.id), false);
  await request(alice, path + '/discard', {}, 409);

  const cancelled = { ...box, id: randomUUID() };
  const cancelPath = '/v1/capsules/' + cancelled.id;
  await request(alice, cancelPath + '/discard', {});
  await request(alice, cancelPath + '/discard', {});
  await request(alice, '/v1/capsules', cancelled, 409);
  await request(alice, cancelPath + '/send-state', undefined, 404);

  const racing = { ...box, id: randomUUID() };
  const racePath = '/v1/capsules/' + racing.id;
  await Promise.all([
    request(alice, '/v1/capsules', racing, [201, 409]),
    request(alice, racePath + '/discard', {}),
  ]);
  await request(alice, racePath + '/send-state', undefined, 404);
  await request(alice, racePath + '/publish', {}, 404);

  const sealing = { ...box, id: randomUUID() };
  const sealPath = '/v1/capsules/' + sealing.id;
  await request(alice, '/v1/capsules', sealing, 201);
  const [sealed, discarded] = await Promise.all([
    request(alice, sealPath + '/publish', {}, [200, 404]),
    request(alice, sealPath + '/discard', {}, [200, 409]),
  ]);
  if (sealed.id) {
    assert.equal(discarded.error, 'conflict');
    assert.deepEqual(await request(alice, sealPath + '/send-state'), { published: true, invited: false });
  } else {
    assert.equal(sealed.error, 'not_found');
    assert.equal(discarded.id, sealing.id);
    await request(alice, sealPath + '/send-state', undefined, 404);
  }
}

export async function smoke() {
  await request(null, '/readyz');
  await request(null, '/v1/me', undefined, 401);
  await request(null, '/v1/inbox', undefined, 401);
  const [alice, bob, charlie] = await Promise.all(['alice', 'bob', 'charlie'].map((username) => login(username)));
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
  await smokeInvitations(alice, bob, charlie, profiles, bobDraft);
  await smokeSentDrafts(alice, bob, bobDraft);
  console.log('Compose smoke passed for Keycloak PKCE, inbox, media, unlock, Kafka passport, invitations, sent capsules, discard races, and publish-response loss.');
}

if (process.argv[1]?.endsWith('smoke.mjs')) await smoke();
