// Uses disposable identities and the loopback Compose lab only.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import { fixture, sql, compose } from './lab-access.mjs';
import { request } from './smoke.mjs';
import { eraseIdentity } from './erase-identity.mjs';
import { audioExchange } from './smoke-journeys.mjs';

const people = [];
async function person(role, moderator = false) {
  const account = await fixture(role, moderator);
  people.push(account);
  return account;
}
const invite = '/v1/invitations';
const prefix = 'lab-' + randomUUID();
const journey = () => ({
  id: randomUUID(), title: randomUUID(), kind: 'venue', recipient_ids: [], code: randomUUID(),
  unlock_at: new Date(Date.now() - 10000).toISOString(),
  stops: [{ radius_m: 60, center: { latitude: 10, longitude: 100 }, message: randomUUID() }],
});
const claim = (person, qr, status) => request(person.token, invite + '/claim', { code: qr.code }, status);
const box = async (person, qr) => {
  const entries = (await request(person.token, '/v1/inbox')).filter(x => x.title === qr.title);
  assert.equal(entries.length, 1);
  return '/v1/capsules/' + entries[0].capsule_id;
};
async function cleanup(account) {
  await request(account.token, '/v1/account/deletion', { confirm: 'DELETE' }, 202);
  assert.ok(await eraseIdentity(account.subject, true));
  people.splice(people.indexOf(account), 1);
}

try {
  const owner = await person('journeyhost');
  const guest = await person('guest');
  const operator = await person('operator', true);
  const create = (qr, status = 201) => request(owner.token, '/v1/journeys', qr, status);
  const trail = { ...journey(), kind: 'trail', recipient_ids: [owner.id] };
  delete trail.code;
  trail.stops.push({ ...trail.stops[0], center: { latitude: 11, longitude: 100 } });
  await create(trail);
  for (const [index, stop] of trail.stops.entries()) {
    const entries = (await request(owner.token, '/v1/inbox')).filter(c => c.title.startsWith(trail.title));
    assert.equal(entries.length,index+1);
    const item = entries.find(c => c.title.endsWith((index+1) + '/2'));
    const path = '/v1/capsules/' + item.capsule_id + '/unlock';
    const sample = { ...stop.center, observed_at: new Date().toISOString(), accuracy_m: 5 };
    await Promise.all([request(owner.token,path,sample),request(owner.token,path,sample)]);
  }
  assert.equal(sql("SELECT count(*) FROM journey_entries e JOIN outbox o ON o.capsule_id=e.capsule_id WHERE e.journey_id='" + trail.id + "' AND o.kind='capsule.published'"),'2');
  assert.equal((await request(owner.token, '/v1/journeys')).find(j=>j.id===trail.id).opened, 1);
  console.log('Two-stop self trail and exactly one publication per stop passed.');
  const original = journey();
  await create(original);
  const invitation = {
    id: randomUUID(), code: original.code, title: randomUUID(), visibility: 'private',
    discovery_mode: 'pin', unlock_at: original.unlock_at, ...original.stops[0],
  };
  await request(owner.token, invite, invitation, 409);
  invitation.code = randomUUID();
  await request(owner.token, invite, invitation, 201);
  await create({ ...journey(), code: invitation.code }, 409);
  await request(owner.token, invite + '/' + invitation.id + '/renew', { code: original.code }, 409);
  await request(owner.token, '/v1/journeys/' + original.id + '/revoke', {});
  assert.equal((await claim(guest, original, 410)).error, 'invite_revoked');
  const expired = journey();
  await create(expired);
  sql("UPDATE journeys SET expires_at=clock_timestamp() WHERE id='" + expired.id + "'");
  assert.equal((await claim(guest, expired, 410)).error, 'invite_expired');

  // Simulate 49 prior guests without creating 49 real OIDC users or sending notifications.
  const limited = journey();
  await create(limited);
  sql(`WITH guests AS (
    INSERT INTO users(issuer,subject,username)
    SELECT '${prefix}',i::text,'${prefix}'||i FROM generate_series(1,49) i RETURNING id
  ), boxes AS (
    INSERT INTO capsules(id,owner_id,recipient_id,title,message,visibility,discovery_mode,center,radius_m,unlock_at,sealed_at)
    SELECT gen_random_uuid(),j.owner_id,g.id,j.title,s.message,'private','pin',s.center,s.radius_m,j.unlock_at,now()
    FROM guests g CROSS JOIN journeys j JOIN journey_stops s ON j.id=s.journey_id WHERE j.id='${limited.id}'
    RETURNING id,recipient_id
  ) INSERT INTO journey_entries(journey_id,recipient_id,position,capsule_id)
    SELECT '${limited.id}',recipient_id,1,id FROM boxes`);
  const responses = await Promise.all([guest, operator].map(p => claim(p, limited, [200,409])));
  assert.equal(responses.filter(r => r.published).length,1);
  assert.equal(responses.filter(r => r.error === 'journey_full').length,1);
  await claim(responses[0].published ? guest : operator, limited);
  assert.equal(sql("SELECT count(*) FROM journey_entries WHERE journey_id='" + limited.id + "'"),'50');
  console.log('Lab QR collision, renewal, revocation, expiry and concurrent last seat passed.');

  const moderated = journey();
  await create(moderated);
  for (const p of [guest,operator]) await claim(p,moderated);
  const paths = await Promise.all([guest,operator].map(p => box(p,moderated)));
  const nearby = await request(guest.token, '/v1/discovery/nearby', moderated.stops[0].center);
  assert.ok(nearby.some(c => paths[0].endsWith(c.id)));
  const status = (await request(owner.token, '/v1/journeys')).find(j => j.id === moderated.id);
  assert.equal(status.found, 1);
  await request(guest.token, paths[0] + '/report', { reason: 'abuse' });
  const reports = '/v1/operator/reports';
  const report = (await request(operator.token, reports)).find(r => paths[0].endsWith(r.capsule_id));
  await request(operator.token, reports + '/' + report.id + '/resolve', { decision: 'remove' });
  await request(guest.token, paths[0] + '/opening', undefined,404);
  await request(operator.token, paths[1] + '/opening', undefined,404);
  await claim(guest,moderated,404);
  const memory = await audioExchange(request, owner.token, guest.token, operator.token, guest.id);
  const keys = sql("SELECT object_key FROM meetup_recordings WHERE meetup_id='" + memory.id + "'").split('\n');
  assert.equal(keys.length,2);
  for (const key of keys) assert.match(key,/^capsules\/meetups\/[a-f0-9-]{36}\/[a-f0-9-]{36}$/);
  const present = key => compose('exec','-T','minio','sh','-c',
    'if test -f "/data/capsules/$1/xl.meta"; then echo yes; else echo no; fi','qa',key) === 'yes';
  assert.ok(keys.every(present));

  // Expire a one-visit pair and the completed pair together. Only the
  // latter should still have playable versions after the worker runs.
  const incomplete = randomUUID();
  const meeting = '/v1/meetups/' + incomplete;
  await request(owner.token, '/v1/meetups', {
    id: incomplete, partner_id: guest.id, starts_at: new Date(Date.now()-60000).toISOString(),
    ends_at: new Date(Date.now()+3600000).toISOString(),
  }, 201);
  await request(guest.token, meeting + '/accept', {});
  const ticket = await request(owner.token, meeting + '/uploads', { kind: 'audio' });
  const form = new FormData();
  Object.entries(ticket.fields).forEach(([k,v]) => form.append(k,v));
  form.append('file',new Blob([Buffer.from('0000ftypM4A A')],{type:'audio/mp4'}),'fixture.m4a');
  assert.ok((await fetch(ticket.url,{method:'POST',body:form})).ok);
  const note = moderated.stops[0];
  await request(owner.token, meeting + '/seal', { ...note, audio: true });
  await request(guest.token, meeting + '/seal', { ...note, center:{ latitude: 11, longitude: 100 } });
  await request(owner.token, meeting + '/visit', { ...note.center, observed_at:new Date().toISOString(), accuracy_m:5 });
  assert.ok(present(ticket.fields.key));
  sql("UPDATE meetups SET ends_at=clock_timestamp() WHERE id IN ('" + memory.id + "','" + incomplete + "')");
  for (let attempt=0; attempt<15 && present(ticket.fields.key); attempt++) await pause(1000);
  assert.ok(!present(ticket.fields.key));
  assert.equal((await request(owner.token, meeting)).state,'expired');
  assert.ok(keys.every(present));
  const after = await request(guest.token,'/v1/meetups/'+memory.id);
  assert.equal(after.state,'opened');
  for (const url of [after.audio_url,after.my_audio_url]) assert.equal((await fetch(url)).status,200);
  console.log('Expired incomplete audio erased while completed paired recordings remained readable.');

  const qr = journey();
  await create(qr);
  await claim(guest,qr);
  await request(guest.token,(await box(guest,qr)) + '/block',{});
  await claim(guest,qr,404);
  const group = { ...journey(), kind:'group', recipient_ids:[operator.id,guest.id] };
  delete group.code;
  await create(group,404);
  assert.equal((await request(operator.token,'/v1/inbox')).some(c=>c.title===group.title),false);
  assert.deepEqual(await request(guest.token, '/v1/passport/meetups'), []);
  await request(guest.token, '/v1/meetups/' + memory.id,undefined,404);
  await claim(operator,qr);
  await cleanup(guest);
  assert.equal(sql("SELECT count(*) FROM meetup_recordings WHERE meetup_id='" + memory.id + "'"),'0');
  assert.equal((await request(owner.token,'/v1/journeys')).find(x=>x.id===qr.id).claimed,1);
  for (let attempt=0; attempt<15 && keys.some(present); attempt++) await pause(1000);
  assert.ok(!keys.some(present),'recording objects still present');
  assert.notEqual((await fetch(memory.url)).status,200);
  await cleanup(owner);
  assert.equal(sql("SELECT count(*) FROM journeys WHERE owner_id='" + owner.id + "'"),'0');
  assert.equal((await request(operator.token,'/v1/inbox')).length,0);
  console.log('Lab moderation, blocking, account erasure and removal of both versioned recordings passed.');
} finally {
  for (const account of [...people]) await cleanup(account);
  sql("DELETE FROM users WHERE issuer='" + prefix + "'");
}
