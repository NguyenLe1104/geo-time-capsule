import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { eraseIdentity } from './erase-identity.mjs';
import { releaseCommunity } from './smoke-community.mjs';
import { request } from './smoke.mjs';
import { adminAPI, compose, fixture, issuer, sql } from './lab-access.mjs';

const sender = await fixture('qaowner');
const receiver = await fixture('qareader');
const operator = await fixture('qaoperator', true);
const center = { latitude: 0, longitude: 0 };
const draft = () => ({
  id: randomUUID(), title: 'QA', message: 'QA', center, radius_m: 100, visibility: 'private',
  discovery_mode: 'radar', unlock_at: new Date(Date.now() - 60000).toISOString(),
});
const reports = '/v1/operator/reports';
const sample = () => ({ ...center, observed_at: new Date().toISOString(), accuracy_m: 5 });
const send = (user, path, body, status) => request(user.token, path, body, status);
const box = async () => {
  const input = { ...draft(), recipient_id: receiver.id };
  await send(sender, '/v1/capsules', input, 201);
  return '/v1/capsules/' + input.id;
};
const published = async () => {
  const path = await box();
  await send(sender, path + '/publish', {});
  return path;
};
const first = await published();
const hidden = await send(receiver, '/v1/library/search', { folder: 'inbox', order: 'newest' });
assert.equal(hidden.items[0].username, '');
const filtered = await send(receiver, '/v1/library/search', { folder: 'inbox', order: 'newest', username: sender.username });
assert.deepEqual(filtered.items, []);
// A locked public radar box must not reveal its author through a block record.
const locked = { ...draft(), visibility: 'public', unlock_at: new Date(Date.now() + 3600000).toISOString() };
await send(sender, '/v1/capsules', locked, 201);
await send(sender, '/v1/capsules/' + locked.id + '/publish', {});
await send(receiver, '/v1/capsules/' + locked.id + '/block', {});
const [anonymousBlock] = await send(receiver, '/v1/blocks');
assert.deepEqual(Object.keys(anonymousBlock).sort(), ['blocked_at', 'id', 'username']);
assert.equal(anonymousBlock.username, '');
assert.notEqual(anonymousBlock.id, sender.id);
assert.ok(Number.isFinite(Date.parse(anonymousBlock.blocked_at)));
await send(receiver, '/v1/blocks/' + sender.id + '/remove', {});
assert.deepEqual(await send(receiver, '/v1/blocks'), [anonymousBlock]);
await send(receiver, '/v1/blocks/' + anonymousBlock.id + '/remove', {});
assert.deepEqual(await send(receiver, '/v1/blocks'), []);
await send(receiver, first + '/unlock', sample());
await releaseCommunity(send, sender, receiver, operator, first);
await send(operator, first + '/report', { reason: 'abuse' }, 404);
await send(operator, first + '/block', {}, 404);
await send(receiver, first + '/report', { reason: 'invalid' }, 400);
await Promise.all([1, 2].map(() => send(receiver, first + '/report', { reason: 'spam' })));
await send(receiver, reports, undefined, 404);
const [report, ...extra] = (await send(operator, reports)).filter((r) => first.endsWith(r.capsule_id));
assert.ok(report && !extra.length);
assert.deepEqual(Object.keys(report).sort(), ['capsule_id', 'created_at', 'id', 'reason']);
const resolve = reports + '/' + report.id + '/resolve';
await send(receiver, resolve, { decision: 'remove' }, 404);
await send(operator, resolve, { decision: 'invalid' }, 400);
await Promise.all([1, 2].map(() => send(operator, resolve, { decision: 'remove' })));
await send(operator, resolve, { decision: 'dismiss' }, 409);
assert.ok(!(await send(operator, reports)).some((r) => r.id === report.id));
await send(receiver, first + '/content', undefined, 404);
await send(receiver, first + '/unlock', sample(), 404);
console.log('Moderation passed: private access, metadata, duplicate report, role, resolution and re-open.');
const second = await published();
await send(receiver, second + '/report', { reason: 'other' });
const dismissed = (await send(operator, reports)).find((r) => second.endsWith(r.capsule_id));
await send(operator, reports + '/' + dismissed.id + '/resolve', { decision: 'dismiss' });
await send(receiver, second + '/opening');
const media = await box();
const ticket = await send(sender, media + '/uploads', { kind: 'photo' });
for (const value of [1, 2]) {
  const form = new FormData();
  Object.entries(ticket.fields).forEach(([key, v]) => form.append(key, v));
  form.append('file', new Blob([Buffer.from([255, 216, 255, 224, value])], { type: 'image/jpeg' }), 'qa.jpg');
  assert.ok((await fetch(ticket.url, { method: 'POST', body: form })).ok);
}
await send(sender, media + '/publish', {});
await send(receiver, media + '/unlock', sample());
const { photo_url: url } = await send(receiver, media + '/content');
assert.equal((await fetch(url)).status, 200);
const key = ticket.fields.key;
assert.match(key, /^capsules\/[a-f0-9-]{36}\/[a-f0-9-]{36}$/);
const present = () => compose('exec', '-T', 'minio', 'sh', '-c', 'if test -f "/data/capsules/$1/xl.meta"; then echo yes; else echo no; fi', 'qa', key) === 'yes';
assert.ok(present());
const preBlock = await box();
const anonymous = { ...draft(), code: randomUUID() };
await send(sender, '/v1/invitations', anonymous, 201);
await send(receiver, second + '/block', {});
await send(receiver, second + '/block', {});
await send(receiver, '/v1/invitations/claim', { code: anonymous.code }, 404);
await send(sender, '/v1/invitations', { ...draft(), expected_username: receiver.username, code: randomUUID() }, 404);
await send(sender, '/v1/capsules', { ...draft(), recipient_id: receiver.id }, 404);
await send(sender, preBlock + '/publish', {}, 404);
await send(receiver, media + '/content', undefined, 404);
await send(receiver, media + '/radar', center, 404);
await send(receiver, media + '/opening', undefined, 404);
await send(receiver, media + '/unlock', sample(), 404);
assert.deepEqual(await send(receiver, '/v1/inbox'), []);
assert.deepEqual(await send(receiver, '/v1/passport'), []);
assert.ok(!(await send(receiver, '/v1/discovery/nearby', center)).some((card) => media.endsWith(card.id)));
for (const [from, to] of [[sender, receiver], [receiver, sender]]) {
  await send(from, '/v1/meetups', {
    id: randomUUID(), partner_id: to.id,
    starts_at: new Date().toISOString(), ends_at: new Date(Date.now() + 3600000).toISOString(),
  }, 404);
}
const attempts = await Promise.all(Array.from({ length: 25 }, () =>
  send(sender, '/v1/invitations', { ...draft(), code: randomUUID() }, [201, 429])));
assert.equal(attempts.filter((item) => item.error === 'rate_limited').length, 6);
await send(sender, '/v1/invitations', anonymous, 201);
await send(sender, '/v1/invitations/' + anonymous.id + '/renew', { code: randomUUID() }, 429);
console.log('Block and quota passed: 20 issued, 6 throttled, retry free, rotation throttled.');
await send(sender, '/v1/diagnostics/crash', {});
await send(sender, '/v1/account/deletion', { confirm: 'NO' }, 400);
const admin = await adminAPI();
for (const user of [sender, receiver, operator]) {
  assert.match(user.subject, /^[0-9a-f-]{36}$/);
  assert.match(user.id, /^[0-9a-f-]{36}$/);
  const receipt = randomUUID();
  const status = () => request(null, '/v1/account/deletion/receipt', { receipt });
  await request(null, '/v1/account/deletion/receipt', { receipt: 'invalid' }, 400);
  assert.deepEqual(await status(), { confirmed: false });
  assert.deepEqual(await send(user, '/v1/account/deletion', { confirm: 'DELETE', receipt }, 202), { status: 'pending' });
  assert.deepEqual(await status(), { confirmed: true });
  assert.deepEqual(await request(null, '/v1/account/deletion/receipt', { receipt: randomUUID() }), { confirmed: false });
  assert.equal((await send(user, '/v1/me', undefined, 403)).error, 'account_deleted');
  const fingerprint = "sha256(convert_to('" + issuer + "' || chr(31) || '" + user.subject + "','UTF8'))";
  assert.equal(sql("SELECT count(*) FROM deleted_accounts WHERE fingerprint=" + fingerprint + " AND subject='" + user.subject + "'"), '1');
  assert.equal(sql("SELECT count(*) FROM users WHERE id='" + user.id + "'"), '0');
  const path = '/users/' + user.subject;
  assert.equal((await admin(path)).username, user.username);
  assert.ok(await eraseIdentity(user.subject, true));
  assert.ok(!(await eraseIdentity(user.subject, true)));
  await admin(path, 'GET', undefined, [404]);
  assert.equal(sql("SELECT count(*) FROM deleted_accounts WHERE completed_at IS NOT NULL AND subject IS NULL AND fingerprint=" + fingerprint), '1');
}
assert.equal(sql("SELECT count(*) FROM media WHERE object_key='" + key + "'"), '0');
assert.equal(sql("SELECT count(*) FROM capsules WHERE owner_id='" + sender.id + "' OR recipient_id='" + receiver.id + "'"), '0');
for (let i = 0; i < 12 && present(); i++) await delay(1000);
assert.ok(!present(), 'MinIO still has versions');
assert.ok([403, 404].includes((await fetch(url)).status), 'signed read still usable');
console.log('Erasure passed: 3 temporary identities removed from DB and Keycloak, 2 MinIO versions removed, old token and signed URL unusable.');
