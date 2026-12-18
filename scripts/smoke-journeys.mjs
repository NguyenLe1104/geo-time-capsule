import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { randomUUID } from 'node:crypto';

const stop = n => ({
  center: { latitude: 16.15 + n * 0.02, longitude: 108.25 },
  radius_m: 80, message: randomUUID(),
});
const sample = ({ center }) => ({ ...center, accuracy_m: 5, observed_at: new Date().toISOString() });
const iso = ms => new Date(Date.now() + ms).toISOString();

export async function audioExchange(request, alice, bob, charlie, partnerID) {
  const id = randomUUID();
  const path = '/v1/meetups/' + id;
  const upload = (user, status) => request(user, path + '/uploads', { kind: 'audio' }, status);
  const memories = async user => (await request(user, '/v1/passport/meetups')).filter(x => x.meetup_id === id);
  await request(alice, '/v1/meetups', { id, partner_id: partnerID, starts_at: iso(-60000), ends_at: iso(3600000) }, 201);
  await upload(alice, 409);
  await request(bob, path + '/accept', {});
  await upload(charlie, 404);
  await request(alice, path + '/uploads', { kind: 'photo' }, 400);
  const a = { ...stop(0), audio: true };
  const b = { ...stop(1), audio: true };
  await request(alice, path + '/seal', a, 422);
  async function send(ticket, bytes) {
    const form = new FormData();
    Object.entries(ticket.fields).forEach(([key, value]) => form.append(key, value));
    form.append('file', new Blob([bytes], { type: 'audio/mp4' }), 'fixture.m4a');
    const response = await fetch(ticket.url, { method: 'POST', body: form, redirect: 'error' });
    assert.ok(response.ok, 'recording upload failed');
  }
  // Small format markers exercise storage, version pinning and access. Playback is a device test.
  const ticket = await upload(alice);
  await send(ticket, Buffer.from('invalid media sample'));
  await request(alice, path + '/seal', a, 422);
  const clipA = Buffer.from('0000ftypM4A A');
  const clipB = Buffer.from('0000ftypM4A B');
  await send(ticket, clipA);
  await send(await upload(bob), clipB);
  await request(alice, path + '/seal', a);
  await send(ticket, clipB);
  await request(alice, path + '/seal', a);
  await request(alice, path + '/seal', { ...a, audio: false }, 409);
  await upload(alice, 409);
  await request(bob, path + '/seal', b);
  await request(alice, path + '/visit', sample(a));
  for (const user of [alice, bob]) {
    assert.equal((await memories(user)).length, 0);
    const d = await request(user, path);
    for (const key of ['audio_url','my_audio_url','opened_at','message','my_message']) assert.ok(!(key in d));
  }
  await request(bob, path + '/visit', sample(b));
  const left = await request(alice, path);
  const right = await request(bob, path);
  for (const [url, expected] of [[left.audio_url,clipB],[right.audio_url,clipA],[left.my_audio_url,clipA],[right.my_audio_url,clipB]]) {
    assert.equal(new URL(url).searchParams.get('X-Amz-Expires'), '60');
    const response = await fetch(url);
    assert.equal(response.status, 200);
    assert.ok(Buffer.from(await response.arrayBuffer()).equals(expected));
  }
  for (const user of [alice, bob]) {
    const items = await memories(user);
    assert.equal(items.length, 1);
    assert.deepEqual(Object.keys(items[0]).sort(), ['meetup_id','opened_at','partner_username']);
    assert.equal(items[0].opened_at, left.opened_at);
  }
  assert.equal((await memories(charlie)).length, 0);
  await request(charlie, path, undefined, 404);
  return { id, url: left.my_audio_url };
}

export async function smokeJourneys(request, alice, bob, charlie, profiles) {
  const path = '/v1/journeys';
  const create = (body, status = 201) => request(alice, path, body, status);
  const received = async (user, item) => (await request(user, '/v1/inbox')).filter(x => x.title.startsWith(item.title));
  const stats = async (item, claimed, found, opened) => {
    const rows = (await request(alice, path)).filter(x => x.id === item.id);
    assert.equal(rows.length, 1);
    assert.deepEqual([rows[0].claimed,rows[0].found,rows[0].opened], [claimed,found,opened]);
    assert.ok(!('code' in rows[0]) && !('recipient_ids' in rows[0]) && !('stops' in rows[0]));
  };
  const item = (kind, recipient_ids, stops) => ({
    id: randomUUID(), title: 'Lab ' + randomUUID(), kind, recipient_ids, stops, unlock_at: iso(-10000),
  });
  const group = item('group', [profiles[1].id,profiles[2].id], [stop(0)]);
  await request(null, path, undefined, 401);
  await create({ ...group, recipient_ids: [profiles[1].id,profiles[1].id] }, 400);
  await create({ ...group, recipient_ids: [profiles[1].id,randomUUID()] }, 404);
  assert.equal((await received(bob, group)).length, 0);
  await Promise.all([create(group),create({ ...group, recipient_ids: [...group.recipient_ids].reverse() })]);
  await create({ ...group, title: 'Other' }, 409);
  await request(bob, path, group, 404);
  assert.equal((await request(bob, path)).some(x => x.id === group.id), false);
  const copies = await Promise.all([bob,charlie].map(async token => {
    const list = await received(token, group);
    assert.equal(list.length, 1);
    return '/v1/capsules/' + list[0].capsule_id;
  }));
  assert.notEqual(copies[0], copies[1]);
  await request(charlie, copies[0] + '/content', undefined, 404);
  await request(bob, copies[0] + '/unlock', sample(group.stops[0]));
  await request(charlie, copies[1] + '/content', undefined, 403);
  await stats(group,2,1,1);
  await request(alice, path + '/' + group.id + '/revoke', {}, 404);
  const trail = item('trail', [profiles[1].id], [stop(1),stop(2),stop(3)]);
  assert.equal((await create({ ...trail, stops: [stop(1),stop(2),stop(1)] }, 400)).error, 'journey_overlap');
  await create(trail);
  for (const [i, current] of trail.stops.entries()) {
    const list = await received(bob, trail);
    assert.equal(list.length, i+1);
    const entry = list.find(x => x.title.endsWith((i+1) + '/3'));
    const box = '/v1/capsules/' + entry.capsule_id;
    await request(bob, box + '/unlock', sample(stop(8)), 422);
    assert.equal((await received(bob, trail)).length, i+1);
    const opened = await Promise.all(Array.from({ length: 5 }, () => request(bob, box + '/unlock', sample(current))));
    assert.equal(new Set(opened.map(x => x.unlocked_at)).size, 1);
    assert.ok((await request(bob, box + '/content')).message === current.message);
    await stats(trail,1,1,i===2 ? 1 : 0);
  }
  assert.equal((await received(charlie, trail)).length, 0);
  const venue = { ...item('venue', [], [stop(4)]), code: randomUUID() };
  const claim = (user, status) => request(user, '/v1/invitations/claim', { code: venue.code }, status);
  await create({ ...venue, unlock_at: iso(8*86400000) }, 400);
  await create(venue);
  await create(venue);
  await create({ ...venue, code: randomUUID() }, 409);
  await claim(alice, 404);
  await stats(venue,0,0,0);
  const receipts = await Promise.all([claim(bob),claim(bob),claim(charlie)]);
  assert.ok(receipts.every(r => r.published));
  await stats(venue,2,0,0);
  assert.equal((await request(alice, '/v1/sent')).some(x => x.title === venue.title),false);
  const entries = await received(bob, venue);
  assert.equal(entries.length,1);
  const box = '/v1/capsules/' + entries[0].capsule_id;
  await request(bob, box + '/radar', stop(0).center,404);
  await stats(venue,2,0,0);
  await request(bob, box + '/radar', venue.stops[0].center);
  await request(bob, box + '/radar', venue.stops[0].center);
  await stats(venue,2,1,0);
  await request(bob, box + '/unlock', sample(venue.stops[0]));
  await stats(venue,2,1,1);
  // A venue owner gets aggregate counts, never a directory of visitors.
  const library = await request(alice, '/v1/library/search', { folder: 'sent', query: venue.title, order: 'newest' });
  assert.equal(library.items.length, 0, 'Venue claims must not appear in the sender library');
  await request(alice, box + '/feedback', undefined, 404);
  await request(bob, box + '/feedback', undefined, 404);
  await request(bob, box + '/feedback', { reaction: 'wow' }, 404);
  const revoke = path + '/' + venue.id + '/revoke';
  await request(bob, revoke, {},404);
  await request(alice, revoke, {});
  await request(alice, revoke, {});
  await claim(bob);
  await audioExchange(request, alice, bob, charlie, profiles[1].id);
  console.log('Group isolation, 3 sequential stops, concurrent retries, QR lab 2 claimed / 1 found / 1 opened, pinned meetup audio and paired passport passed.');
}
