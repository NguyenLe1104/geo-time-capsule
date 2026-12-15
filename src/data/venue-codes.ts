import * as SecureStore from 'expo-secure-store';
import { Share } from 'react-native';
import { createMMKV } from 'react-native-mmkv';
import { z } from 'zod';

import { env } from '@/core/config/env';
import { invitationLink, inviteCodeSchema } from '@/domain/invitation';

const index = createMMKV({ id: 'capsule-venue-index' });
const prefix = (owner: string) => 'venue-' + z.uuid().parse(owner) + '.';
const key = (owner: string, id: string) => prefix(owner) + z.uuid().parse(id);
let writes = Promise.resolve();

function update(task: () => Promise<void>) {
  writes = writes.then(task, task);
  return writes;
}

export function rememberVenue(owner: string, id: string, code: string) {
  return update(async () => {
    const name = key(owner, id);
    index.set(name, true);
    await SecureStore.setItemAsync(name, inviteCodeSchema.parse(code));
  });
}

export async function venueLink(owner: string, id: string) {
  await writes.catch(() => undefined);
  const saved = inviteCodeSchema.safeParse(await SecureStore.getItemAsync(key(owner, id)));
  if (!saved.success) throw new Error('Mã QR chỉ có trên máy đã tạo hành trình này.');
  return invitationLink(saved.data, env.EXPO_PUBLIC_INVITE_BASE_URL);
}

export async function shareVenue(owner: string, id: string) {
  const saved = inviteCodeSchema.safeParse(await SecureStore.getItemAsync(key(owner, id)));
  if (!saved.success) throw new Error('Không tìm thấy mã trên máy này.');
  const link = invitationLink(saved.data, env.EXPO_PUBLIC_INVITE_BASE_URL);
  await Share.share({ title: 'Nhận hộp thời gian', message: 'Mở lời mời để nhận hộp thời gian.\n' + link + '\nMã nhận: ' + saved.data });
}

export function forgetVenues(owner: string, id?: string) {
  return update(async () => {
    const keys = id ? [key(owner, id)] : index.getAllKeys().filter((name) => name.startsWith(prefix(owner)));
    for (const name of keys) {
      await SecureStore.deleteItemAsync(name);
      index.remove(name);
    }
  });
}
