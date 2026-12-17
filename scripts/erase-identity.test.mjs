import test from 'node:test';
import assert from 'node:assert/strict';
import { removeFromRealm } from './erase-identity.mjs';

const realm = 'https://admin.example.test/admin/realms/capsules';
const subject = 'c54d4955-8bc4-41be-89cc-880299c3a1e0';
const missing = () => Response.json({ error: 'User not found' }, { status: 404 });
const ok = () => Response.json({ realm: 'capsules' });
const present = () => Response.json({ id: subject });
function run(steps) {
  return removeFromRealm(realm, subject, 'fixture', async () => steps.shift());
}

test('reject a gateway 404, wrong realm, wrong subject or an unconfirmed delete', async () => {
  await assert.rejects(run([new Response(null, { status: 404 })]));
  await assert.rejects(run([Response.json({ realm: 'another' })]));
  await assert.rejects(run([ok(), Response.json({ id: 'another' })]));
  await assert.rejects(run([ok(), Response.json(404)]));
  await assert.rejects(run([ok(), Response.json({ error: 'Not Found' }, { status: 404 })]));
  await assert.rejects(run([ok(), present(), missing()]));
  await assert.rejects(run([ok(), present(), new Response(null, { status: 204 }), present()]));
});

test('verify identity before deleting and recover an interrupted completion', async () => {
  const calls = [];
  const replies = [ok(), present(), new Response(null, { status: 204 }), missing()];
  await removeFromRealm(realm, subject, 'fixture', async (url, options) => {
    calls.push([url, options.method]);
    return replies.shift();
  });
  assert.deepEqual(calls.map(([, method]) => method), ['GET', 'GET', 'DELETE', 'GET']);
  assert.equal(calls[2][0], realm + '/users/' + subject);
  await run([ok(), missing()]);
});
