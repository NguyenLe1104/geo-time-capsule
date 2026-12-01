import * as Location from 'expo-location';
import { AndroidImportance, requestPermissionsAsync, scheduleNotificationAsync, setNotificationChannelAsync } from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

import type { Card } from '@/domain/capsule';

const storage = createMMKV({ id: 'capsule-alerts' });
const task = 'capsule-regions';
const channel = 'nearby-capsules';

if (!TaskManager.isTaskDefined(task)) {
  TaskManager.defineTask<{ eventType: Location.GeofencingEventType; region: Location.LocationRegion }>(task, async ({ data, error }) => {
    if (!alertsEnabled() || error || data?.eventType !== Location.GeofencingEventType.Enter || !data.region.identifier) return;
    const key = 'notify:' + data.region.identifier;
    const now = Date.now();
    if (now - (storage.getNumber(key) ?? 0) < 24 * 60 * 60 * 1000) return;
    await scheduleNotificationAsync({
      content: { title: 'Hộp thời gian', body: 'Bạn đang ở gần một hộp thời gian.' },
      trigger: Platform.OS === 'android' ? { channelId: channel } : null,
    });
    storage.set(key, now);
  });
}

export function alertsEnabled() {
  return storage.getBoolean('enabled') ?? false;
}

export async function setAlerts(enabled: boolean) {
  if (!enabled) {
    storage.set('enabled', false);
    if (await Location.hasStartedGeofencingAsync(task)) await Location.stopGeofencingAsync(task);
    return;
  }
  if (Platform.OS === 'android') {
    await setNotificationChannelAsync(channel, { name: 'Hộp ở gần', importance: AndroidImportance.DEFAULT });
  }
  const foreground = await Location.requestForegroundPermissionsAsync();
  if (!foreground.granted) throw new Error('Hãy cấp quyền vị trí.');
  const background = await Location.requestBackgroundPermissionsAsync();
  if (!background.granted) throw new Error('Hãy cấp quyền vị trí nền trong cài đặt.');
  const notifications = await requestPermissionsAsync();
  if (!notifications.granted) throw new Error('Hãy cấp quyền thông báo.');
  storage.set('enabled', true);
}

export async function monitor(cards: Card[]) {
  if (!alertsEnabled()) return;
  const regions = cards.flatMap((card) => card.center ? [{
    identifier: card.id, latitude: card.center.latitude, longitude: card.center.longitude,
    radius: Math.max(150, card.radius_m), notifyOnEnter: true, notifyOnExit: false,
  }] : []).slice(0, 20);
  if (regions.length) {
    await Location.startGeofencingAsync(task, regions);
  } else if (await Location.hasStartedGeofencingAsync(task)) {
    await Location.stopGeofencingAsync(task);
  }
}
