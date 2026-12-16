import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { createMMKV } from 'react-native-mmkv';
import { z } from 'zod';

import { localDraftSchema, mediaNameSchema, type DraftMedia, type LocalDraft } from '@/domain/local-draft';
import { APIError, type CapsuleAPI } from './api';
import { clearSentInvite, saveSentInvite } from './invitations';

const storage = createMMKV({ id: 'capsule-local-drafts' });
const activeDrafts = new Set<string>();
const keyOf = (owner: string, id: string) => owner + '.' + id;

function folder(owner: string, id: string) {
  return new Directory(Paths.document, 'capsule-drafts', z.uuid().parse(owner), z.uuid().parse(id));
}

export function readDraft(owner: string, id: string): LocalDraft | undefined {
  const raw = storage.getString(keyOf(owner, id));
  if (!raw) return undefined;
  try {
    const value: unknown = JSON.parse(raw);
    const parsed = localDraftSchema.safeParse(value);
    return parsed.success && parsed.data.id === id ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export function listDrafts(owner: string): LocalDraft[] {
  const prefix = owner + '.';
  return storage.getAllKeys().filter((key) => key.startsWith(prefix))
    .flatMap((key) => readDraft(owner, key.slice(prefix.length)) ?? [])
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function saveDraft(owner: string, draft: LocalDraft) {
  const saved = { ...draft, updatedAt: Date.now() };
  storage.set(keyOf(owner, saved.id), JSON.stringify(saved));
  return saved;
}

function mediaFile(owner: string, id: string, name: string) {
  return new File(folder(owner, id), mediaNameSchema.parse(name));
}

export function mediaURI(owner: string, id: string, name: string) {
  const file = mediaFile(owner, id, name);
  return file.exists ? file.uri : undefined;
}

export async function copyDraftMedia(owner: string, id: string, kind: DraftMedia, uri: string) {
  const source = new File(uri);
  if (!source.size || source.size > (kind === 'photo' ? 8 : 3) * 1024 * 1024) {
    throw new Error('Tệp vượt giới hạn dung lượng hoặc không còn trên thiết bị.');
  }
  const directory = folder(owner, id);
  directory.create({ intermediates: true, idempotent: true });
  const name = Crypto.randomUUID() + (kind === 'photo' ? '.jpg' : '.m4a');
  await source.copy(new File(directory, name));
  return name;
}

export function removeDraftMedia(owner: string, id: string, name?: string) {
  if (!name) return;
  try {
    const file = mediaFile(owner, id, name);
    if (file.exists) file.delete();
  } catch {
    // A cleanup error must not undo a draft already saved with the new attachment.
  }
}

export function removeLocalDraft(owner: string, id: string) {
  const directory = folder(owner, id);
  if (directory.exists) directory.delete();
  storage.remove(keyOf(owner, id));
}

export function removeAccountDrafts(owner: string) {
  const account = z.uuid().parse(owner);
  // Include corrupted drafts and files with no remaining MMKV record.
  for (const key of storage.getAllKeys()) {
    if (key.startsWith(account + '.')) storage.remove(key);
  }
  const directory = new Directory(Paths.document, 'capsule-drafts', account);
  if (directory.exists) directory.delete();
}

export async function withDraftOperation<T>(owner: string, id: string, operation: () => Promise<T>): Promise<T> {
  const key = keyOf(owner, id);
  if (activeDrafts.has(key)) throw new Error('Bản nháp đang được xử lý. Hãy thử lại sau.');
  activeDrafts.add(key);
  try {
    return await operation();
  } finally {
    activeDrafts.delete(key);
  }
}

export async function discardLocalDraft(api: CapsuleAPI, owner: string, draft: LocalDraft) {
  await withDraftOperation(owner, draft.id, async () => {
    if (draft.submission) await api.discardDraft(draft.id);
    removeLocalDraft(owner, draft.id);
    await clearSentInvite(draft.id).catch(() => undefined);
  });
}

async function sendState(api: CapsuleAPI, id: string) {
  try {
    return await api.sendState(id);
  } catch (error) {
    if (error instanceof APIError && error.code === 'not_found') return undefined;
    throw error;
  }
}

export async function sendDraft(api: CapsuleAPI, owner: string, draft: LocalDraft): Promise<'published' | 'invited'> {
  return withDraftOperation(owner, draft.id, async () => {
    const submission = draft.submission;
    if (!submission) throw new Error('Hãy xem lại bản nháp trước khi gửi.');
    const { capsule, invitationCode, username } = submission;
    const state = await sendState(api, capsule.id);
    if (state?.published) return 'published';

    if (!state?.invited) {
      await api.create(invitationCode ? { ...capsule, recipient_id: owner } : capsule);
      for (const kind of ['photo', 'audio'] satisfies DraftMedia[]) {
        const name = draft[kind];
        if (!name) continue;
        const uri = mediaURI(owner, capsule.id, name);
        if (!uri) throw new Error('Tệp của bản nháp đã bị xóa khỏi thiết bị.');
        try {
          await api.upload(capsule.id, kind, uri);
        } catch (error) {
          if (error instanceof APIError && error.code === 'conflict' && (await sendState(api, capsule.id))?.published) {
            return 'published';
          }
          throw error;
        }
      }
    }
    if (invitationCode) {
      await api.createInvitation(capsule, invitationCode, username || undefined);
      await saveSentInvite(capsule.id, invitationCode);
      return 'invited';
    }
    await api.publish(capsule.id);
    return 'published';
  });
}
