// Run separately from the API and its media worker. No subject is accepted
// on the command line. PostgreSQL is the only source of work.
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { erasureQueue } from './erase-identity.mjs';

export function options(args, env) {
  const [mode, flag, ...rest] = args;
  assert.ok((mode === '--once' || mode === '--watch') && !rest.length);
  const lab = flag === '--isolated-lab';
  assert.ok(flag === undefined || lab);
  if (lab) {
    assert.ok(env.COMPOSE_PROJECT_NAME === 'geo-load51' &&
      env.CAPSULE_SMOKE_ISSUER === 'http://127.0.0.1:28081/realms/capsules' &&
      env.CAPSULE_SMOKE_API === 'http://127.0.0.1:28082' &&
      !env.CAPSULE_SMOKE_PASSWORD && !env.ERASURE_CLIENT_SECRET);
  }
  const size = env.ERASURE_BATCH_SIZE ?? '10';
  assert.ok(/^[1-9][0-9]?$|^100$/.test(size));
  return { lab, once: mode === '--once', limit: Number(size) };
}

export async function run(queue, { once, limit }, report, wait = sleep) {
  let cursor = '';
  let delay = 30000;
  for (;;) {
    let result;
    try {
      const { pending, oldest_seconds, keys } = queue.list(limit, cursor);
      let completed = 0, failed = 0;
      for (const key of keys) {
        try {
          if (await queue.erase(key)) completed++;
        } catch {
          // The next pass will verify the identity again, including when
          // deletion succeeded but the confirmation or DB update was lost.
          failed++;
        }
      }
      cursor = keys.at(-1) ?? '';
      result = { status: failed ? 'partial' : 'ok', pending, oldest_seconds,
        completed, failed, skipped: keys.length - completed - failed };
    } catch {
      result = { status: 'queue_unavailable' };
    }
    report(result);
    if (once) return result.status === 'ok' ? 0 : result.status === 'partial' ? 1 : 2;
    delay = result.status === 'ok' ? 30000 : Math.min(delay * 2, 300000);
    await wait(delay);
  }
}

if (import.meta.main) {
  try {
    const config = options(process.argv.slice(2), process.env);
    process.exitCode = await run(erasureQueue(config.lab), config, result => console.log(JSON.stringify(result)));
  } catch {
    console.error('Identity erasure worker unavailable. Check arguments and configuration.');
    process.exitCode = 2;
  }
}
