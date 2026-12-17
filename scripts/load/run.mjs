import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { login } from '../smoke.mjs';
import { options, summary } from './metrics.mjs';

const { mode, clients } = options(process.argv.slice(2), process.env);
const compose = (...args) => execFileSync('docker', ['compose', '-p', 'geo-load51', '-f', 'compose.yaml',
  '-f', 'compose.load.yaml', ...args], { encoding: 'utf8', timeout: 10000 }).trim();
const redis = (...args) => compose('exec', '-T', 'redis-geo', 'redis-cli', ...args);
const samples = new Map();
let firstRequest, lastResponse;
let errors = 0;

class LoadError extends Error {}

function check(ok, message) {
  if (!ok) throw new LoadError(message);
}

async function call(token, name, path, body, expected = 200) {
  const start = performance.now();
  if (name) firstRequest ??= start;
  try {
    const response = await fetch(process.env.CAPSULE_SMOKE_API + '/v1/' + path, {
      method: body === undefined ? 'GET' : 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    check(response.status === expected, (name ?? 'me') + ' HTTP ' + response.status);
    return await response.json();
  } catch (error) {
    errors++;
    throw error;
  } finally {
    if (name) {
      if (!samples.has(name)) samples.set(name, []);
      lastResponse = performance.now();
      samples.get(name).push(lastResponse - start);
    }
  }
}

// Finish in-flight requests before reporting a failed stage.
async function parallel(items, fn) {
  const results = await Promise.allSettled(items.map(fn));
  const failure = results.find(result => result.status === 'rejected');
  if (failure) throw failure.reason;
  return results.map(result => result.value);
}

async function signIn() {
  const users = [];
  for (let i = 0; i < clients; i += 5) {
    const batch = Array.from({ length: 5 }, (_, j) => 'load' + (i + j + 1));
    users.push(...await parallel(batch, async username => {
      const token = await login(username);
      const profile = await call(token, null, 'me');
      check(profile.username === username && profile.id, 'Unexpected profile');
      return { token, id: profile.id };
    }));
  }
  check(new Set(users.map(user => user.id)).size === clients, 'Duplicate identity');
  return users;
}

async function discovery(users) {
  const center = { latitude: 16.061, longitude: 108.227 };
  const nearby = (user, name) => call(user.token, name, 'discovery/nearby', center);
  const cards = await nearby(users[0], null);
  check(cards.length === 40 && cards.every(card => card.visibility === 'public'), 'Check seed');
  console.log(JSON.stringify({ cards: cards.length, sha256: createHash('sha256').update(JSON.stringify(cards)).digest('hex') }));
  const stalled = mode === 'stalled';
  if (stalled) {
    check(compose('exec', '-T', 'api', 'printenv', 'REDIS_GEO_URL') === 'redis://redis-geo:6379/0',
      'Restore the API cache before simulating a stall');
    check(redis('EXISTS', 'capsules:public:ready') === '1' && Number(redis('ZCARD', 'capsules:public:geo')) >= 99,
      'Wait for GEO indexing');
    // Redis resumes automatically even if this process is interrupted.
    check(redis('CLIENT', 'PAUSE', '8000', 'ALL') === 'OK', 'Cannot simulate stalled Redis');
  }
  try {
    await parallel(users, async user => {
      for (let i = 0; i < (stalled ? 1 : 20); i++) {
        const result = await nearby(user, 'nearby');
        check(JSON.stringify(result) === JSON.stringify(cards), 'Discovery changed under load');
      }
    });
  } finally {
    if (stalled) redis('CLIENT', 'UNPAUSE');
  }
  check(summary(samples.get('nearby')).p95_ms < (stalled ? 1000 : 300), 'Discovery latency exceeded budget');
}

async function main() {
  check(compose('port', 'api', '8080') === '127.0.0.1:28082' &&
    compose('port', 'keycloak', '8080') === '127.0.0.1:28081', 'Load stack is not running');
  const users = await signIn();
  let passed = false;
  try {
    if (mode === 'flow') await flow(users);
    else await discovery(users);
    passed = true;
  } finally {
    const elapsed = firstRequest === undefined ? 0 : lastResponse - firstRequest;
    const requests = [...samples.values()].reduce((total, values) => total + values.length, 0);
    console.log(JSON.stringify({ mode, clients, passed, requests, httpErrors: errors, elapsed_ms: Math.ceil(elapsed),
      requests_per_second: elapsed ? Math.round(1000 * requests / elapsed) : 0,
      metrics: Object.fromEntries([...samples].map(([name, times]) => [name, summary(times)])) }));
  }
}

main().catch(error => {
  // Never dump request objects, login assertions, tokens or capsule data.
  console.error('Load check failed:', error instanceof LoadError ? error.message : error.name);
  process.exitCode = 1;
});

async function flow(users) {
  const marker = 'load-' + randomUUID();
  const center = { latitude: Math.random() * 80 - 40, longitude: Math.random() * 180 - 90 };
  const boxes = users.map((sender, i) => {
    const recipient = users[(i + 1) % clients];
    const outsider = users[(i + 2) % clients];
    const draft = {
      id: randomUUID(), title: marker, message: randomUUID(), center, radius_m: 100,
      visibility: 'private', recipient_id: recipient.id, discovery_mode: 'radar',
      unlock_at: new Date(Date.now() - 10000).toISOString(),
    };
    return { sender, recipient, outsider, draft, path: 'capsules/' + draft.id };
  });

  await parallel(boxes, async ({ sender, draft, path }) => {
    await call(sender.token, 'draft', 'capsules', draft, 201);
    await call(sender.token, 'publish', path + '/publish', {});
    await call(sender.token, 'republish', path + '/publish', {});
  });
  await parallel(boxes, async ({ recipient, outsider, draft, path }) => {
    const { items } = await call(recipient.token, 'inbox', 'inbox?limit=25');
    const own = items.filter(item => item.title === marker);
    check(own.length === 1 && own[0].capsule_id === draft.id && own[0].status === 'due', 'Incorrect inbox');
    const cards = await call(recipient.token, 'nearby', 'discovery/nearby', center);
    const visible = cards.filter(card => card.title === marker);
    check(visible.length === 1 && visible[0].id === draft.id && !('center' in visible[0]), 'Incorrect radar');
    await call(outsider.token, 'denied', path + '/content', undefined, 404);
    await call(recipient.token, 'locked', path + '/content', undefined, 403);
  });

  const lag = await parallel(boxes, async ({ recipient, draft, path }) => {
    const token = recipient.token;
    const sample = { ...center, observed_at: new Date().toISOString(), accuracy_m: 5 };
    const opened = await call(token, 'unlock', path + '/unlock', sample);
    const start = performance.now();
    const retry = await call(token, 'retry', path + '/unlock', sample);
    const content = await call(token, 'content', path + '/content');
    check(opened.capsule_id === draft.id && opened.unlocked_at &&
      opened.unlocked_at === retry.unlocked_at && opened.unlocked_at === content.unlocked_at &&
      content.message === draft.message, 'Inconsistent unlock or content');
    do {
      const entries = await call(token, 'passport', 'passport');
      if (entries.some(entry => entry.capsule_id === draft.id)) return performance.now() - start;
      await delay(500);
    } while (performance.now() - start < 30000);
    throw new LoadError('Passport did not catch up');
  });
  console.log(JSON.stringify({ marker, passport_visible: summary(lag) }));
  await audit(marker);
}

// The marker is generated locally, never taken from CLI input or an API response.
async function audit(marker) {
  const query = `
    WITH boxes AS (SELECT id, recipient_id FROM capsules WHERE title='${marker}'),
    valid AS (
      SELECT b.id FROM boxes b
      JOIN unlocks u ON u.capsule_id=b.id
      JOIN passport p ON p.capsule_id=b.id
      JOIN outbox e ON e.capsule_id=b.id
      GROUP BY b.id
      HAVING count(*)=3 AND count(e.published_at)=3 AND count(DISTINCT e.kind)=3
        AND bool_and(e.kind IN ('capsule.published','capsule.unlocked','capsule.time_reached'))
        AND bool_and(u.user_id=b.recipient_id AND p.user_id=b.recipient_id AND p.unlocked_at=u.unlocked_at)
        AND count(*) FILTER (WHERE e.kind='capsule.unlocked' AND e.user_id=b.recipient_id)=1
    )
    SELECT (SELECT count(*) FROM boxes),count(*) FROM valid`;
  for (let i = 0; i < 30; i++) {
    const result = compose('exec', '-T', 'postgres', 'psql', '-U', 'capsule', '-d', 'capsule',
      '-XqAt', '-v', 'ON_ERROR_STOP=1', '-c', query);
    if (result === clients + '|' + clients) return;
    await delay(1000);
  }
  throw new LoadError('Unlock, Passport or outbox mismatch');
}
