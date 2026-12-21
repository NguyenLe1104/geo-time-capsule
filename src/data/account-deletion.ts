import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { createMMKV } from 'react-native-mmkv';
import { z } from 'zod';

import { deletionConfirmed, type CapsuleAPI } from './api';
import { forgetFirstSteps } from './auth-onboarding';
import { removeAccountDrafts } from './drafts';
import { clearPendingInvite, clearSentInvite, pendingInvite } from './invitations';
import { forgetDeletedDevice } from './push';
import { bindDeletionReceipt, isSessionReceipt, sessionRevision } from './session';
import { forgetVenues } from './venue-codes';

// Keep unbounded invitation ID lists out of SecureStore. Codes and receipts stay encrypted.
const index = createMMKV({ id: 'capsule-deletion-index' });
const markerKey = (owner: string) => 'capsule-deletion-' + owner;
const maxChecks = 3;
const markerSchema = z.object({
  receipt: z.uuidv4(), pending: z.uuidv4().optional(),
  checks: z.number().int().nonnegative().default(0), notified: z.boolean().default(false),
});
type Marker = z.infer<typeof markerSchema>;
const active = new Set<string>();

async function markerFor(owner: string) {
  const raw = await SecureStore.getItemAsync(markerKey(owner));
  if (!raw) return;
  const data: unknown = JSON.parse(raw);
  return markerSchema.parse(data);
}

async function cleanup(owner: string, marker: Marker, api: CapsuleAPI | undefined, current = true) {
  const raw: unknown = JSON.parse(index.getString(owner) ?? '[]');
  const invitations = z.array(z.uuid()).parse(raw);
  const results = await Promise.allSettled([
    Promise.resolve().then(() => forgetFirstSteps(owner)),
    Promise.resolve().then(() => removeAccountDrafts(owner)),
    forgetDeletedDevice(current ? api : undefined, owner),
    forgetVenues(owner),
    current && marker.pending && clearPendingInvite(marker.pending),
    ...invitations.map(clearSentInvite),
  ]);
  const cleared = results.every((result) => result.status === 'fulfilled');
  if (cleared) {
    await SecureStore.deleteItemAsync(markerKey(owner));
    index.remove(owner);
  }
  return { cleared };
}

// Recovery is read-only on the server, even when a new account has since signed in.
export async function resumeAccountDeletions(api?: CapsuleAPI, foreground = false) {
  for (const owner of index.getAllKeys()) {
    if (!z.uuid().safeParse(owner).success || active.has(owner)) continue;
    active.add(owner);
    const revision = sessionRevision();
    try {
      const marker = await markerFor(owner);
      if (!marker) { index.remove(owner); continue; }
      // After three attempts, only recheck once on app launch or foreground.
      // Keep the receipt in case the server completes the request later.
      if (!foreground && marker.checks >= maxChecks) continue;
      const confirmed = await deletionConfirmed(marker.receipt).catch(() => undefined);
      // OIDC discovery may still be offline even though the deletion receipt is reachable.
      const current = await isSessionReceipt(marker.receipt) && revision === sessionRevision();
      if (!confirmed) {
        const checks = Math.min(maxChecks, marker.checks + 1);
        const notify = current && !marker.notified && (confirmed === false || checks === maxChecks);
        await SecureStore.setItemAsync(markerKey(owner), JSON.stringify({
          ...marker, checks, notified: marker.notified || notify,
        }));
        if (notify && revision === sessionRevision()) return { unconfirmed: true };
        continue;
      }
      const result = await cleanup(owner, marker, api, current);
      if (current && revision === sessionRevision()) return result;
    } catch {
      // Retry this owner's receipt on reconnect without delaying other owners.
    } finally {
      active.delete(owner);
    }
  }
}

export async function requestAccountDeletion(api: CapsuleAPI, owner: string) {
  z.uuid().parse(owner);
  if (active.has(owner)) throw new Error('Đang kiểm tra yêu cầu xóa. Hãy thử lại sau.');
  active.add(owner);
  const revision = sessionRevision();
  try {
    const previous = await markerFor(owner);
    if (previous) {
      const confirmed = await deletionConfirmed(previous.receipt).catch(() => undefined);
      if (confirmed === undefined) throw new Error('Chưa kiểm tra được yêu cầu trước. Hãy kiểm tra kết nối rồi thử lại.');
      if (confirmed) return await cleanup(owner, previous, api);
    }
    const invitations = await api.invitations();
    const marker = markerSchema.parse({ receipt: previous?.receipt ?? Crypto.randomUUID(), pending: await pendingInvite() });
    index.set(owner, JSON.stringify(invitations.map(({ capsule_id }) => capsule_id)));
    await SecureStore.setItemAsync(markerKey(owner), JSON.stringify(marker));
    await bindDeletionReceipt(marker.receipt, revision);
    try {
      await api.requestDeletion('DELETE', marker.receipt);
    } catch {
      const confirmed = await deletionConfirmed(marker.receipt).catch(() => undefined);
      if (confirmed === undefined) {
        throw new Error('Mất kết nối. Chưa rõ máy chủ đã nhận yêu cầu xóa hay chưa. Ứng dụng sẽ kiểm tra lại. Nếu vẫn chưa có xác nhận, hãy chọn xóa và xác nhận lại khi có mạng.');
      }
      if (!confirmed) throw new Error('Máy chủ chưa xác nhận yêu cầu xóa. Bản nháp vẫn được giữ. Để gửi lại, hãy chọn xóa và xác nhận lần nữa.');
    }
    return await cleanup(owner, marker, api);
  } finally {
    active.delete(owner);
  }
}
