import { localDraftSchema, type Delivery, type DraftMedia, type LocalDraft, type Submission } from '@/domain/local-draft';
import { failedDelivery } from '@/domain/outbox';
import { APIError, type CapsuleAPI } from './api';
import { assertDraftIdle, mediaURI, readDraft, removeLocalDraft, saveDraft, withDraftOperation } from './drafts';
import { clearSentInvite, saveSentInvite } from './invitations';
import { sessionRevision } from './session';

const sending = new Map<string, AbortController>();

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
      if ((await api.me({ signal })).id !== owner) return 'owner-changed';
      check();
      if (delivery.nextAt) checkpoint(delivery.uploaded);
      const state = await sendState(api, id, signal);
      check();
      if (state?.published) {
        removeLocalDraft(owner, id, 'published');
        return 'published';
      }
      if (state?.invited && !invitationCode) throw new APIError('conflict');
      if (!state?.invited) {
        if (!state && (delivery.uploaded.photo || delivery.uploaded.audio)) checkpoint({});
        check(await api.create(invitationCode ? { ...capsule, recipient_id: owner } : capsule, signal));
        for (const kind of ['photo', 'audio'] satisfies DraftMedia[]) {
          const name = draft[kind];
          if (!name || delivery.uploaded[kind] === name) continue;
          const uri = mediaURI(owner, id, name);
          if (!uri) throw new APIError('invalid_media');
          await api.upload(id, kind, uri, signal);
          check();
          checkpoint({ ...delivery.uploaded, [kind]: name });
        }
      }
      if (invitationCode) {
        check(await api.createInvitation(capsule, invitationCode, username || undefined, signal));
        await saveSentInvite(id, invitationCode);
        // A confirmed account deletion may have cleaned this draft during the SecureStore write.
        if (!readDraft(owner, id)) await clearSentInvite(id);
        check();
        removeLocalDraft(owner, id, 'invited');
        return 'invited';
      }
      check(await api.publish(id, signal));
      removeLocalDraft(owner, id, 'published');
      return 'published';
    } catch (error) {
      if (!current() || (signal.aborted && !timeout)) return;
      if (error instanceof APIError && error.code === 'conflict') {
        const state = await sendState(api, id, signal).catch(() => undefined);
        if (!current() || (signal.aborted && !timeout)) return;
        if (state?.published) {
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
