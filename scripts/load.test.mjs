import assert from 'node:assert/strict';
import test from 'node:test';
import { options, summary } from './load/metrics.mjs';

const lab = {
  COMPOSE_PROJECT_NAME: 'geo-load51',
  CAPSULE_SMOKE_API: 'http://127.0.0.1:28082',
  CAPSULE_SMOKE_ISSUER: 'http://127.0.0.1:28081/realms/capsules',
};

test('load runner requires explicit consent, dedicated ports and bounded concurrency', () => {
  const args = ['--isolated-lab', 'flow', '100'];
  assert.deepEqual(options(args, lab), { mode: 'flow', clients: 100 });
  assert.equal(options(['--isolated-lab', 'discovery'], lab).clients, 20);
  assert.equal(options(['--isolated-lab', 'stalled'], lab).clients, 5);
  for (const override of [
    { COMPOSE_PROJECT_NAME: 'geo-time-capsule' },
    { CAPSULE_SMOKE_API: 'https://example.test' },
    { CAPSULE_SMOKE_ISSUER: 'http://localhost:18081/realms/capsules' },
    { CAPSULE_SMOKE_PASSWORD: 'override' },
  ]) {
    assert.throws(() => options(args, { ...lab, ...override }), /disposable/);
  }
  for (const invalid of [args.slice(1), [...args, 'extra'], ['--isolated-lab', 'flow', '101'],
    ['--isolated-lab', 'stalled', '100'], ['--isolated-lab', 'unknown']]) {
    assert.throws(() => options(invalid, lab));
  }
});

test('nearest rank percentiles use all samples and round latency up', () => {
  const times = Array.from({ length: 100 }, (_, i) => 100.1 - i);
  assert.deepEqual(summary(times), { count: 100, p50_ms: 51, p95_ms: 96, p99_ms: 100, max_ms: 101 });
  assert.equal(summary([1.2]).p95_ms, 2);
  assert.throws(() => summary([]), /Missing/);
});
