import type { CapsuleAPI } from './api';
import { notificationsOff, type NotificationOptions } from '@/domain/notifications';

export class NotificationPermissionError extends Error {}
export function setNotificationViewer(_owner?: string) {}
export function notificationOptions(_owner: string): NotificationOptions { return notificationsOff; }
export async function saveNotificationOptions(_api: CapsuleAPI, _owner: string, _options: NotificationOptions) {
  throw new Error('Thông báo hộp thời gian có trên Android và iOS.');
}
export async function restoreNotificationDevice(_api: CapsuleAPI, _owner: string) { return false; }
export async function releaseNotificationDevice(_api: CapsuleAPI) {}
export async function forgetDeletedDevice(_api: CapsuleAPI | undefined, _owner: string) {}
