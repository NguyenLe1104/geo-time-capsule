import { z } from 'zod';

export const pointSchema = z.object({ latitude: z.number(), longitude: z.number() });
export type Point = z.infer<typeof pointSchema>;

export const userSchema = z.object({ id: z.uuid(), username: z.string() });
export const idSchema = z.object({ id: z.uuid() });

export const cardSchema = z.object({
  id: z.uuid(), title: z.string(), visibility: z.enum(['private', 'public']),
  discovery_mode: z.enum(['pin', 'radar']), radius_m: z.number(),
  unlock_at: z.iso.datetime({ offset: true }), center: pointSchema.optional(), distance_m: z.number(),
});
export type Card = z.infer<typeof cardSchema>;

export const radarSchema = z.object({ bearing: z.number(), distance_m: z.number() });
export const unlockSchema = z.object({ capsule_id: z.uuid(), unlocked_at: z.iso.datetime({ offset: true }) });
export const entrySchema = unlockSchema.extend({ title: z.string() });
export const inboxItemSchema = z.object({
  capsule_id: z.uuid(),
  title: z.string(),
  unlock_at: z.iso.datetime({ offset: true }),
  status: z.enum(['opened', 'due', 'not_due']),
});
export type InboxItem = z.infer<typeof inboxItemSchema>;
export const contentSchema = z.object({
  title: z.string(), message: z.string(), photo_url: z.url().optional(), audio_url: z.url().optional(),
  sender_username: userSchema.shape.username.optional(),
  unlocked_at: unlockSchema.shape.unlocked_at.optional(),
});
export type CapsuleContent = z.infer<typeof contentSchema>;
export const uploadSchema = z.object({ url: z.url(), fields: z.record(z.string(), z.string()) });

export const draftSchema = cardSchema.pick({ id: true, title: true, visibility: true, discovery_mode: true, unlock_at: true }).extend({
  message: z.string(), recipient_id: z.uuid().optional(), center: pointSchema,
  radius_m: z.number().int().min(20).max(500),
});
export type Draft = z.infer<typeof draftSchema>;

export const sendStateSchema = z.object({ published: z.boolean(), invited: z.boolean() });
export const sentItemSchema = inboxItemSchema.omit({ status: true }).extend({
  sealed_at: z.iso.datetime({ offset: true }),
  visibility: cardSchema.shape.visibility,
  recipient_username: z.string().optional(),
  invitation_status: z.literal('claimed').optional(),
});

export function parseLocalDate(value: string): Date | null {
  const parts = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(value.trim());
  if (!parts) return null;
  const [, y, m, d, h, min] = parts.map(Number);
  const date = new Date(y, m - 1, d, h, min);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d ||
      date.getHours() !== h || date.getMinutes() !== min) return null;
  return date;
}

export function formatLocalDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-') +
    ' ' + [pad(date.getHours()), pad(date.getMinutes())].join(':');
}
