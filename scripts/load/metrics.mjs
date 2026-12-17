export function summary(samples) {
  if (!samples.length) throw new Error('Missing samples');
  const sorted = [...samples].sort((a, b) => a - b);
  const percentile = n => Math.ceil(sorted[Math.ceil(n * sorted.length / 100) - 1]);
  return { count: sorted.length, p50_ms: percentile(50), p95_ms: percentile(95), p99_ms: percentile(99), max_ms: percentile(100) };
}

export function options(args, env) {
  const [flag, mode, clients, ...rest] = args;
  if (flag !== '--isolated-lab' || rest.length ||
      env.COMPOSE_PROJECT_NAME !== 'geo-load51' ||
      env.CAPSULE_SMOKE_API !== 'http://127.0.0.1:28082' ||
      env.CAPSULE_SMOKE_ISSUER !== 'http://127.0.0.1:28081/realms/capsules' ||
      env.CAPSULE_SMOKE_PASSWORD) {
    throw new Error('Use the disposable stack described in docs/LOAD_TEST.md');
  }
  if (mode === 'flow' && ['5', '20', '50', '100'].includes(clients)) return { mode, clients: Number(clients) };
  if (mode === 'discovery' && !clients) return { mode, clients: 20 };
  if (mode === 'stalled' && !clients) return { mode, clients: 5 };
  throw new Error('Expected discovery, stalled, or flow 5|20|50|100');
}
