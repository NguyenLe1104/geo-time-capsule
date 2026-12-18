import { localDraftSchema, type Delivery, type DraftMedia, type LocalDraft, type Submission } from '@/domain/local-draft';
import { failedDelivery } from '@/domain/outbox';
import { APIError, type CapsuleAPI } from './api';
import { assertDraftIdle, mediaURI, readDraft, removeLocalDraft, saveDraft, withDraftOperation } from './drafts';
import { clearSentInvite, saveSentInvite } from './invitations';
import { sessionRevision } from './session';

const sending = new Map<string, AbortController>();
const inviteWrites = new Map<string, Promise<void>>();

// SecureStore cannot cancel an in-flight write. Reuse it on a retry so an
// older completion cannot erase the code that a newer attempt just saved.
function persistInvite(owner: string, id: string, code: string) {
  const key = owner + '.' + id;
  const pending = inviteWrites.get(key);
  if (pending) return pending;
  const write = saveSentInvite(id, code).then(async () => {
    // Discard or account erasure may have run after the worker stopped waiting.
    if (!readDraft(owner, id)) await clearSentInvite(id);
  }).finally(() => inviteWrites.delete(key));
  inviteWrites.set(key, write);
  return write;
}

export function confirmDelivery(owner: string, draft: LocalDraft, submission: Submission) {
  assertDraftIdle(owner, draft.id);
  const current = readDraft(owner, draft.id);
  // Compare both normalized snapshots. A late media change can share the same timestamp.
  if (!current || JSON.stringify(current) !== JSON.stringify(localDraftSchema.parse(draft))
    || (current.delivery?.status === 'queued' && !current.delivery.nextAt)) {
    throw new Error('Bản nháp đã thay đổi. Hãy mở lại để kiểm tra.');
  }
  // Save the reviewed payload and opt-in in one MMKV write, before any request.
  const queued = localDraftSchema.parse({
    ...current, submission: current.submission ?? submission,
    delivery: { owner, status: 'queued', failures: 0, nextAt: 0, uploaded: current.delivery?.uploaded ?? {} },
  });
  return saveDraft(owner, queued);
}

export function pauseDelivery(owner: string, id: string) {
  const draft = readDraft(owner, id);
  if (draft?.delivery?.status !== 'queued') return;
  saveDraft(owner, { ...draft, delivery: { ...draft.delivery, status: 'paused' } });
  sending.get(owner + '.' + id)?.abort();
}

async function sendState(api: CapsuleAPI, id: string, signal: AbortSignal) {
  try {
    return await api.sendState(id, signal);
  } catch (error) {
    if (error instanceof APIError && error.code === 'not_found') return undefined;
    throw error;
  }
}

// Called serially by the foreground worker. Re-read under the same lock as
// discard and media replacement, including on a manual retry.
export function sendQueuedDraft(api: CapsuleAPI, owner: string, id: string, foreground: AbortSignal) {
  return withDraftOperation(owner, id, async () => {
    const draft = readDraft(owner, id);
    if (foreground.aborted || !draft?.submission || draft.delivery?.status !== 'queued' || draft.delivery.nextAt > Date.now()) return;
    const { capsule, invitationCode, username } = draft.submission;
    const revision = sessionRevision();
    const controller = new AbortController();
    const { signal } = controller;
    const stop = () => controller.abort();
    const key = owner + '.' + id;
    sending.set(key, controller);
    foreground.addEventListener('abort', stop);
    let timeout = false;
    const timer = setTimeout(() => { timeout = true; stop(); }, 120_000);
    // A shared token refresh or native write may outlive cancellation. Stop
    // awaiting each operation here so its late result cannot resume this send.
    const cancelled = new Promise<never>((_, reject) => {
      signal.addEventListener('abort', () => reject(new Error('Đã dừng gửi.')), { once: true });
    });
    const wait = <T>(operation: Promise<T>) => Promise.race([cancelled, operation]);
    let delivery: Delivery = draft.delivery;
    function current() {
      return !foreground.aborted && revision === sessionRevision()
        && readDraft(owner, id)?.delivery?.status === 'queued';
    }
    function check(response?: { id: string }) {
      if (signal.aborted || !current()) throw new Error('Đã dừng gửi.');
      if (response && response.id !== id) throw new APIError('conflict');
    }
    const checkpoint = (uploaded: Delivery['uploaded']) => {
      delivery = { ...delivery, nextAt: 0, uploaded };
      saveDraft(owner, { ...draft, delivery });
    };
    try {
      // A profile from a different session must never send this draft.
      const profile = await wait(api.me({ signal }));
      check();
      if (profile.id !== owner) return 'owner-changed';
      if (delivery.nextAt) checkpoint(delivery.uploaded);
      const state = await wait(sendState(api, id, signal));
      check();
      if (state?.published) {
        removeLocalDraft(owner, id, 'published');
        return 'published';
      }
      if (state?.invited && !invitationCode) throw new APIError('conflict');
      if (!state?.invited) {
        if (!state && (delivery.uploaded.photo || delivery.uploaded.audio)) checkpoint({});
        check(await wait(api.create(invitationCode ? { ...capsule, recipient_id: owner } : capsule, signal)));
        for (const kind of ['photo', 'audio'] satisfies DraftMedia[]) {
          const name = draft[kind];
          if (!name || delivery.uploaded[kind] === name) continue;
          const uri = mediaURI(owner, id, name);
          if (!uri) throw new APIError('invalid_media');
          await wait(api.upload(id, kind, uri, signal));
          check();
          checkpoint({ ...delivery.uploaded, [kind]: name });
        }
      }
      if (invitationCode) {
        check(await wait(api.createInvitation(capsule, invitationCode, username || undefined, signal)));
        await wait(persistInvite(owner, id, invitationCode));
        check();
        removeLocalDraft(owner, id, 'invited');
        return 'invited';
      }
      check(await wait(api.publish(id, signal)));
      removeLocalDraft(owner, id, 'published');
      return 'published';
    } catch (error) {
      if (!current() || (signal.aborted && !timeout)) return;
      if (!signal.aborted && error instanceof APIError && error.code === 'conflict') {
        const state = await wait(sendState(api, id, signal)).catch(() => undefined);
        if (!current() || (signal.aborted && !timeout)) return;
        if (!signal.aborted && state?.published) {
          removeLocalDraft(owner, id, 'published');
          return 'published';
        }
      }
      const code = !timeout && error instanceof APIError ? error.code : 'network';
      saveDraft(owner, { ...draft, delivery: failedDelivery(delivery, code, Date.now()) });
    } finally {
      clearTimeout(timer);
      foreground.removeEventListener('abort', stop);
      sending.delete(key);
    }
  });
}
