import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { createMMKV } from 'react-native-mmkv';
import { z } from 'zod';

import {
  notificationDeviceSchema, notificationOptionsSchema, notificationsOff, notificationTargetSchema, type NotificationOptions,
} from '@/domain/notifications';
import type { CapsuleAPI } from './api';

const storage = createMMKV({ id: 'capsule-push-preferences' });
const tokenKey = 'capsule-push-registration';
const registrationSchema = z.object({ token: notificationDeviceSchema.shape.token, owner: z.uuid() });
type Registration = z.infer<typeof registrationSchema>;
let ownerInApp: string | undefined;
const signedOut = new WeakSet<CapsuleAPI>();
let pending = Promise.resolve();

// SecureStore and the server share one device token across account changes.
function enqueue<T>(operation: () => Promise<T>) {
  const result = pending.then(operation);
  pending = result.then(() => undefined, () => undefined);
  return result;
}

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const target = notificationTargetSchema.safeParse(notification.request.content.data);
    const visible = !target.success || ownerInApp === target.data.recipient_id;
    return { shouldShowBanner: visible, shouldShowList: visible, shouldPlaySound: false, shouldSetBadge: false };
  },
});

export class NotificationPermissionError extends Error {
  constructor() {
    super('Hãy cho phép thông báo của app trong cài đặt điện thoại.');
  }
}

export function setNotificationViewer(owner?: string) {
  ownerInApp = owner;
}

export function notificationOptions(owner: string): NotificationOptions {
  try {
    const data: unknown = JSON.parse(storage.getString(owner) ?? '{}');
    const preferences = notificationOptionsSchema.safeParse(data);
    return preferences.success ? preferences.data : notificationsOff;
  } catch {
    return notificationsOff;
  }
}

async function registration() {
  const raw = await SecureStore.getItemAsync(tokenKey);
  if (!raw) return undefined;
  try {
    const data: unknown = JSON.parse(raw);
    const parsed = registrationSchema.safeParse(data);
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

async function channels() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('new-capsules', {
    name: 'Hộp mới', importance: AndroidImportance.DEFAULT,
  });
  await Notifications.setNotificationChannelAsync('due-capsules', {
    name: 'Đến giờ mở', importance: AndroidImportance.DEFAULT,
  });
}

function permitted(permission: Notifications.NotificationPermissionsStatus) {
  return permission.granted || permission.ios?.status === IosAuthorizationStatus.PROVISIONAL;
}

async function forget(previous: Registration, signal?: AbortSignal) {
  const current = await registration();
  if (!signal?.aborted && current?.owner === previous.owner && current.token === previous.token) {
    await SecureStore.deleteItemAsync(tokenKey);
  }
}

async function disable(api: CapsuleAPI, previous: Registration) {
  await api.notificationDevice({ token: previous.token, ...notificationsOff });
  await forget(previous);
}

async function register(api: CapsuleAPI, owner: string, options: NotificationOptions, previous?: Registration) {
  const projectID = z.uuid().parse(Constants.expoConfig?.extra?.eas?.projectId);
  const token = await Notifications.getExpoPushTokenAsync({ projectId: projectID }).catch(() => {
    throw new Error('Chưa đăng ký được thông báo đẩy. Hãy kiểm tra kết nối và cấu hình Firebase của bản cài.');
  });
  if (previous && previous.token !== token.data) await disable(api, previous);
  await api.notificationDevice({ token: token.data, ...options });
  await SecureStore.setItemAsync(tokenKey, JSON.stringify({ owner, token: token.data }));
  storage.set(owner, JSON.stringify(options));
}

export function saveNotificationOptions(api: CapsuleAPI, owner: string, options: NotificationOptions) {
  return enqueue(async () => {
    if (signedOut.has(api)) return;
    const previous = await registration();
    if (!options.new_capsules && !options.due_capsules) {
      if (previous?.owner === owner) await disable(api, previous);
      storage.set(owner, JSON.stringify(options));
      return;
    }
    await channels();
    if (!permitted(await Notifications.requestPermissionsAsync())) throw new NotificationPermissionError();
    await register(api, owner, options, previous);
  });
}

export function restoreNotificationDevice(api: CapsuleAPI, owner: string) {
  return enqueue(async () => {
    if (signedOut.has(api)) return false;
    let previous = await registration();
    if (previous && previous.owner !== owner) {
      await disable(api, previous);
      previous = undefined;
    }
    const options = notificationOptions(owner);
    const granted = permitted(await Notifications.getPermissionsAsync());
    if (!granted || (!options.new_capsules && !options.due_capsules)) {
      if (previous) await disable(api, previous);
      if (!granted) storage.set(owner, JSON.stringify(notificationsOff));
    } else {
      await channels();
      await register(api, owner, options, previous);
    }
    return granted;
  });
}

export async function forgetDeletedDevice(api: CapsuleAPI | undefined, owner: string) {
  if (api) signedOut.add(api);
  if (ownerInApp === owner) setNotificationViewer();
  storage.remove(owner);
  const cleanup = enqueue(async () => {
    // A registration already in the queue may have restored this preference.
    storage.remove(owner);
    const previous = await registration();
    if (previous?.owner === owner) await forget(previous);
  });
  // An in-flight FCM registration must not keep a deleted account signed in.
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([cleanup, new Promise<void>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Chưa dọn xong thông báo trên máy.')), 2500);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

export async function releaseNotificationDevice(api: CapsuleAPI) {
  if (signedOut.has(api)) return;
  const owner = ownerInApp;
  signedOut.add(api);
  setNotificationViewer();
  const controller = new AbortController();
  const { signal } = controller;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Bound both time spent waiting in the queue and a send stuck refreshing credentials.
  const deadline = new Promise<void>((resolve) => {
    timer = setTimeout(() => { controller.abort(); resolve(); }, 2500);
  });
  const release = enqueue(async () => {
    if (signal.aborted) return;
    const previous = await registration();
    if (!previous || signal.aborted || (owner && owner !== previous.owner)) return;
    await Promise.race([api.notificationDevice({ token: previous.token, ...notificationsOff }, signal), deadline]);
    if (!signal.aborted) await forget(previous, signal);
  });
  try {
    await Promise.race([release, deadline]);
  } finally {
    clearTimeout(timer);
  }
}
