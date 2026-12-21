import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Share } from 'react-native';

import { env } from '@/core/config/env';
import { invitationLink, parseInviteCode } from '@/domain/invitation';

const pendingKey = 'capsule-invite-pending';
const sentKey = (id: string) => 'capsule-invite-sent-' + id;
const renewalKey = (id: string) => 'capsule-invite-renew-' + id;
let writes = Promise.resolve();
const listeners = new Set<() => void>();

function writePending(update: () => Promise<void>) {
  writes = writes.then(update, update);
  return writes.then(() => { for (const refresh of listeners) refresh(); });
}

// Warm links can arrive while the authentication screen is already mounted.
export function watchPendingInvite(onChange: (present: boolean) => void) {
  let revision = 0;
  const refresh = () => {
    const current = ++revision;
    void pendingInvite().then(code => {
      if (revision === current) onChange(!!code);
    }).catch(() => undefined);
  };
  listeners.add(refresh);
  refresh();
  return () => {
    revision++;
    listeners.delete(refresh);
  };
}

export function rememberInvite(code: string) {
  return writePending(() => SecureStore.setItemAsync(pendingKey, code));
}

export async function pendingInvite() {
  await writes.catch(() => undefined);
  return parseInviteCode(await SecureStore.getItemAsync(pendingKey));
}

export function clearPendingInvite(code: string) {
  return writePending(async () => {
    if (await SecureStore.getItemAsync(pendingKey) === code) await SecureStore.deleteItemAsync(pendingKey);
  });
}

export function saveSentInvite(id: string, code: string) {
  return SecureStore.setItemAsync(sentKey(id), code);
}

export async function clearSentInvite(id: string) {
  await SecureStore.deleteItemAsync(sentKey(id));
  await SecureStore.deleteItemAsync(renewalKey(id));
}

export async function renewSentInvite(id: string, renew: (code: string) => Promise<unknown>) {
  const code = parseInviteCode(await SecureStore.getItemAsync(renewalKey(id))) ?? Crypto.randomUUID();
  await SecureStore.setItemAsync(renewalKey(id), code);
  await renew(code);
  await saveSentInvite(id, code);
  await SecureStore.deleteItemAsync(renewalKey(id));
}

export async function shareSentInvite(id: string) {
  const code = parseInviteCode(await SecureStore.getItemAsync(sentKey(id)));
  if (!code || await SecureStore.getItemAsync(renewalKey(id))) {
    throw new Error('Mã chưa sẵn sàng trên thiết bị này. Hãy tạo mã mới.');
  }
  const link = invitationLink(code, env.EXPO_PUBLIC_INVITE_BASE_URL);
  await Share.share({
    title: 'Lời mời Hộp thời gian',
    message: `Mình gửi bạn một lời mời Hộp thời gian.\n${link}\nMã nhận: ${code}\nBạn có thể dán mã ở mục Nhận lời mời sau khi đăng nhập.`,
  });
}
