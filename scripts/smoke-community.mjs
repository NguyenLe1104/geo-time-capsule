import assert from 'node:assert/strict';

// Exercise a new box only. Never change the existing lab users' settings or contacts.
export async function smokeCommunity(request, sender, reader, outsider, box) {
  const id = box.id;
  const path = '/v1/capsules/' + id + '/feedback';
  const reply = { reaction: 'thanks', message: 'Thank you' };
  const notices = () => request(reader, '/v1/notices');
  const mark = '/v1/notices/' + id + '/read';
  await request(null, '/v1/profile', undefined, 401);
  await request(reader, '/v1/operator/users/search', { username: 'alice' }, 404);
  await request(reader, '/v1/operator/reports', undefined, 404);
  await request(reader, '/v1/notices?offset=-1', undefined, 400);
  await request(reader, '/v1/profile', { operator: true }, 400);
  const profile = await request(reader, '/v1/profile');
  assert.equal(profile.username, 'bob');
  assert.equal(profile.operator, false);
  for (const kind of ['new', 'due']) {
    await request(outsider, mark, { kind }, 404);
    const before = await notices();
    assert.ok(before.items.some(n => n.capsule_id === id && n.kind === kind && !n.read));
    await Promise.all([1, 2].map(() => request(reader, mark, { kind })));
    const after = await notices();
    assert.ok(after.items.some(n => n.capsule_id === id && n.kind === kind && n.read));
  }
  const library = (token, folder, username) => request(token, '/v1/library/search',
    { folder, username, order: 'newest', query: box.title.toUpperCase(), status: 'opened' });
  for (const [token, folder, username] of [[reader, 'inbox', 'alice'], [sender, 'sent', 'bob']]) {
    const result = await library(token, folder, username);
    assert.ok(result.items.some(item => item.capsule_id === id && item.username === username));
    assert.ok(result.items.every(item => !('message' in item || 'center' in item)));
  }
  assert.ok(!(await library(outsider, 'inbox', 'alice')).items.some(item => item.capsule_id === id));
  await request(reader, '/v1/library/search', { folder: 'all', order: 'oldest' }, 400);
  await request(outsider, path, undefined, 404);
  await request(outsider, path, reply, 404);
  await request(outsider, path + '/remove', {}, 404);
  await request(sender, path, reply, 404);
  await request(reader, path, { ...reply, reaction: 'invalid' }, 400);
  await Promise.all([1, 2].map(() => request(reader, path, reply)));
  const replies = await request(sender, path);
  assert.equal(replies.length, 1);
  assert.ok(replies[0].message === reply.message && replies[0].username === 'bob');
  await request(reader, path, reply);
  assert.equal((await request(reader, path))[0].updated_at, replies[0].updated_at);
  await request(reader, path, { reaction: 'heart' });
  assert.equal((await request(sender, path))[0].message, '');
  await request(reader, path + '/remove', {});
  assert.deepEqual(await request(sender, path), []);
  console.log('Community passed for library isolation, notices, read receipts, private feedback and retries.');
}

// Only temporary users from release-lab. Keep the sender's invitation allowance
// intact for its separate rate-limit test.
export async function releaseCommunity(send, sender, receiver, moderator, path) {
  const profile = { display_name: 'Bạn thân', avatar: 'moon', profile_visibility: 'friends', allow_requests: false };
  const invite = () => send(receiver, '/v1/friends', { username: sender.username });
  const contacts = user => send(user, '/v1/friends');
  const action = (user, target, action, status) => send(user, '/v1/friends/' + target.id, { action }, status);
  const restrict = (user, target, restricted, status) =>
    send(user, '/v1/operator/users/' + target.id + '/restriction', { restricted }, status);
  await send(sender, '/v1/profile', profile);
  await send(receiver, '/v1/friends', { username: sender.username }, 404);
  await send(sender, '/v1/profile', { ...profile, allow_requests: true });
  await Promise.all([invite(), invite()]);
  assert.equal((await contacts(sender))[0].status, 'incoming');
  assert.equal((await contacts(receiver))[0].display_name, undefined);
  await action(receiver, sender, 'accept', 404);
  await action(moderator, sender, 'accept', 404);
  await action(sender, receiver, 'decline');
  await invite();
  await action(receiver, sender, 'cancel');
  await invite();
  await action(sender, receiver, 'accept');
  await action(sender, receiver, 'accept');
  assert.equal((await contacts(receiver))[0].display_name, profile.display_name);
  await send(sender, '/v1/profile', { ...profile, allow_requests: true, profile_visibility: 'private' });
  assert.equal((await contacts(receiver))[0].avatar, undefined);
  await action(receiver, sender, 'remove');
  await invite();
  await action(sender, receiver, 'block');
  assert.deepEqual(await contacts(receiver), []);
  const [directBlock] = await send(sender, '/v1/blocks');
  assert.notEqual(directBlock.id, receiver.id);
  assert.equal(directBlock.username, receiver.username);
  await send(receiver, '/v1/friends', { username: sender.username }, 404);
  await send(moderator, '/v1/blocks/' + directBlock.id + '/remove', {});
  assert.equal((await send(sender, '/v1/blocks')).length, 1);
  await send(sender, '/v1/blocks/' + directBlock.id + '/remove', {});
  assert.deepEqual(await contacts(sender), []);
  await invite();
  await action(sender, receiver, 'accept');
  assert.ok((await send(moderator, '/v1/profile')).operator);
  for (const invalid of [{}, { username: null }]) {
    await send(moderator, '/v1/operator/users/search', invalid, 400);
    await send(receiver, '/v1/operator/users/search', invalid, 404);
  }
  const search = username => send(moderator, '/v1/operator/users/search', { username });
  assert.equal((await search(sender.username))[0].id, sender.id);
  await restrict(receiver, sender, true, 404);
  await restrict(moderator, moderator, true, 400);
  await Promise.all([restrict(moderator, sender, true), restrict(moderator, sender, true)]);
  assert.ok((await search('')).some(u => u.id === sender.id && u.restricted));
  assert.equal((await send(sender, '/v1/capsules', {}, 403)).error, 'account_restricted');
  assert.equal((await send(sender, '/v1/profile')).restricted, true);
  await restrict(moderator, sender, false);
  assert.equal((await send(sender, '/v1/profile')).restricted, false);
  await send(receiver, path + '/feedback', { reaction: 'wow' });
  await send(receiver, path + '/block', {});
  assert.deepEqual(await contacts(receiver), []);
  assert.deepEqual(await send(sender, path + '/feedback'), []);
  await send(receiver, path + '/feedback', undefined, 404);
  assert.equal((await send(receiver, '/v1/notices')).unread, 0);
  const [openedBlock] = await send(receiver, '/v1/blocks');
  assert.notEqual(openedBlock.id, sender.id);
  assert.equal(openedBlock.username, sender.username);
  await send(receiver, '/v1/blocks/' + openedBlock.id + '/remove', {});
  assert.deepEqual(await contacts(receiver), []);
  assert.equal((await send(receiver, path + '/feedback')).length, 1);
  console.log('Profiles, friendships, block/unblock, restricted sends and moderator checks passed.');
}
