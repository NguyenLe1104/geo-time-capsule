import { z } from 'zod';

export const notificationOptionsSchema = z.object({
  new_capsules: z.boolean(),
  due_capsules: z.boolean(),
});
export type NotificationOptions = z.infer<typeof notificationOptionsSchema>;
export const notificationsOff: NotificationOptions = { new_capsules: false, due_capsules: false };

export const notificationDeviceSchema = notificationOptionsSchema.extend({
  token: z.string().regex(/^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{1,150}\]$/),
});
export type NotificationDevice = z.infer<typeof notificationDeviceSchema>;
export const notificationTargetSchema = z.object({
  kind: z.literal('capsule-notification'),
  capsule_id: z.uuid(),
  recipient_id: z.uuid(),
});
