import type { Delivery, LocalDraft } from './local-draft';

const delays = [5_000, 15_000, 60_000, 180_000];
const transient = new Set(['network', 'unknown', 'internal_error', 'database_unavailable', 'rate_limited']);

export function failedDelivery(delivery: Delivery, code: string, now: number): Delivery {
  const delay = delays[delivery.failures];
  const retry = delay !== undefined && transient.has(code);
  return {
    ...delivery,
    status: retry ? 'queued' : 'failed',
    failures: delivery.failures + 1,
    nextAt: retry ? now + Math.max(delay, code === 'rate_limited' ? 60_000 : 0) : 0,
    error: /^[a-z_]{1,48}$/.test(code) ? code : 'unknown',
    uploaded: code === 'invalid_media' ? {} : delivery.uploaded,
  };
}

export function nextDelivery(drafts: LocalDraft[], owner: string) {
  let next: { id: string; nextAt: number } | undefined;
  for (const { id, submission, delivery } of drafts) {
    if (submission?.capsule.id !== id || delivery?.owner !== owner || delivery.status !== 'queued') continue;
    if (!next || delivery.nextAt <= next.nextAt) next = { id, nextAt: delivery.nextAt };
  }
  return next;
}
