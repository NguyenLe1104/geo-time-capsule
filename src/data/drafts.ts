import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { createMMKV } from 'react-native-mmkv';
import { z } from 'zod';

import { localDraftSchema, mediaNameSchema, type DraftMedia, type LocalDraft } from '@/domain/local-draft';
import type { CapsuleAPI } from './api';
import { clearSentInvite } from './invitations';

const storage = createMMKV({ id: 'capsule-local-drafts' });
const activeDrafts = new Set<string>();
const keyOf = (owner: string, id: string) => owner + '.' + id;
export type SentResult = 'published' | 'invited';
type DraftListener = (owner: string, id: string, sent?: SentResult) => void;
const listeners = new Set<DraftListener>();

// Publish only submission changes and removals. Autosave runs on each keystroke.
export function watchDrafts(owner: string, changed: (id: string, sent?: SentResult) => void) {
  const listener: DraftListener = (account, id, sent) => {
    if (account === owner) changed(id, sent);
  };
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function folder(owner: string, id: string) {
  return new Directory(Paths.document, 'capsule-drafts', z.uuid().parse(owner), z.uuid().parse(id));
}

export function readDraft(owner: string, id: string): LocalDraft | undefined {
  const raw = storage.getString(keyOf(owner, id));
  if (!raw) return undefined;
  try {
    const value: unknown = JSON.parse(raw);
    const parsed = localDraftSchema.safeParse(value);
    if (!parsed.success || parsed.data.id !== id) return;
    if (parsed.data.delivery && parsed.data.delivery.owner !== owner) return;
    return parsed.data;
  } catch {
    return undefined;
  }
}

// Used only to decide whether to retry an offline sign-in restore. No owner is
// selected for sending until the current session has returned a valid profile.
export function hasQueuedDrafts() {
  return storage.getAllKeys().some((key) => {
    const [owner, id] = key.split('.');
    return readDraft(owner, id)?.delivery?.status === 'queued';
  });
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
  if (saved.submission) listeners.forEach((listener) => listener(owner, saved.id));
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

export function removeLocalDraft(owner: string, id: string, sent?: SentResult) {
  const directory = folder(owner, id);
  if (directory.exists) directory.delete();
  storage.remove(keyOf(owner, id));
  listeners.forEach((listener) => listener(owner, id, sent));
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

export function assertDraftIdle(owner: string, id: string) {
  if (activeDrafts.has(keyOf(owner, id))) throw new Error('Bản nháp đang được xử lý. Hãy thử lại sau.');
}

export async function withDraftOperation<T>(owner: string, id: string, operation: () => Promise<T>): Promise<T> {
  assertDraftIdle(owner, id);
  const key = keyOf(owner, id);
  activeDrafts.add(key);
  try {
    return await operation();
  } finally {
    activeDrafts.delete(key);
  }
}

export async function discardLocalDraft(api: CapsuleAPI, owner: string, draft: LocalDraft) {
  await withDraftOperation(owner, draft.id, async () => {
    const current = readDraft(owner, draft.id);
    if (!current) return;
    // Never resume sending after a discard whose response was lost.
    if (current.delivery?.status === 'queued') {
      saveDraft(owner, { ...current, delivery: { ...current.delivery, status: 'paused' } });
    }
    if (current.submission) await api.discardDraft(draft.id);
    removeLocalDraft(owner, draft.id);
    await clearSentInvite(draft.id).catch(() => undefined);
  });
}
