import * as Crypto from 'expo-crypto';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { Platform } from 'react-native';

import { anniversaryTime, type MemoryKind } from '@/domain/anniversary';

const prefix = 'anniversary-';
const channelId = 'capsule-anniversaries';
let generation = 0;

async function identifier(owner: string, kind: MemoryKind, id: string) {
  return prefix + await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, [owner, kind, id].join('/'));
}

export async function anniversaryEnabled(owner: string, kind: MemoryKind, id: string) {
  const key = await identifier(owner, kind, id);
  return (await Notifications.getAllScheduledNotificationsAsync()).some((request) => request.identifier === key);
}

export async function clearAnniversaries() {
  generation++;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(scheduled.filter((request) => request.identifier.startsWith(prefix))
    .map((request) => Notifications.cancelScheduledNotificationAsync(request.identifier)));
}

export async function setAnniversary(owner: string, kind: MemoryKind, id: string, openedAt: string, enabled: boolean) {
  const session = generation;
  const key = await identifier(owner, kind, id);
  if (session !== generation) return false;
  if (!enabled) {
    await Notifications.cancelScheduledNotificationAsync(key);
    return false;
  }
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(channelId, {
      name: 'Ngày kỷ niệm', importance: AndroidImportance.DEFAULT,
    });
  }
  const granted = await Notifications.requestPermissionsAsync();
  if (!granted.granted && granted.ios?.status !== IosAuthorizationStatus.PROVISIONAL) {
    throw new Error('Hãy cấp quyền thông báo trong cài đặt để nhận nhắc kỷ niệm.');
  }
  if (session !== generation) return false;
  const scheduled = await Notifications.scheduleNotificationAsync({
    identifier: key,
    content: { title: 'Hộp thời gian', body: 'Hôm nay có một kỷ niệm. Hãy ghé lại Hộ chiếu của bạn.' },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.YEARLY, channelId, ...anniversaryTime(openedAt) },
  });
  if (session !== generation) {
    await Notifications.cancelScheduledNotificationAsync(scheduled);
    return false;
  }
  return true;
}
