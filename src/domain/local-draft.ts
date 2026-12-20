import { z } from 'zod';

import { draftSchema, type Draft } from './capsule';
import { inviteCodeSchema, inviteUsernameSchema } from './invitation';

export const mediaNameSchema = z.string().regex(/^[0-9a-f-]{36}\.(jpg|m4a)$/);
const submissionSchema = z.object({
  capsule: draftSchema,
  username: z.string(),
  invitationCode: inviteCodeSchema.optional(),
});
export type Submission = z.infer<typeof submissionSchema>;
const modeSchema = z.enum(['public', 'recipient', 'invitation']);
export type DraftAudience = z.infer<typeof modeSchema>;

// Only an explicit confirmation creates this record. Older submissions stay manual.
const deliverySchema = z.object({
  owner: z.uuid(),
  status: z.enum(['queued', 'paused', 'failed']),
  failures: z.number().int().nonnegative(),
  nextAt: z.number().int().nonnegative(),
  uploaded: z.object({ photo: mediaNameSchema.optional(), audio: mediaNameSchema.optional() }),
  error: z.string().regex(/^[a-z_]{1,48}$/).optional(),
});
export type Delivery = z.infer<typeof deliverySchema>;

export const localDraftSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  message: z.string(),
  unlockAt: z.iso.datetime({ offset: true }),
  radius: z.string(),
  latitude: z.string(),
  longitude: z.string(),
  audience: modeSchema,
  username: z.string(),
  discovery: draftSchema.shape.discovery_mode,
  updatedAt: z.number(),
  photo: mediaNameSchema.optional(),
  audio: mediaNameSchema.optional(),
  submission: submissionSchema.optional(),
  delivery: deliverySchema.optional(),
}).refine((draft) => {
  if (!draft.submission) return !draft.delivery;
  const { capsule, invitationCode } = draft.submission;
  if (capsule.id !== draft.id) return false;
  if (!draft.delivery) return true;
  if (draft.audience === 'public') return capsule.visibility === 'public' && !capsule.recipient_id && !invitationCode;
  if (capsule.visibility !== 'private') return false;
  return draft.audience === 'invitation' ? !!invitationCode && !capsule.recipient_id : !!capsule.recipient_id && !invitationCode;
});

export type LocalDraft = z.infer<typeof localDraftSchema>;
export type DraftMedia = 'photo' | 'audio';

export function emptyDraft(id: string, now: number, recipient?: string): LocalDraft {
  return {
    id, title: '', message: '', unlockAt: new Date(now + 180_000).toISOString(),
    radius: '100', latitude: '', longitude: '', audience: 'recipient', username: recipient ?? '',
    discovery: 'pin', updatedAt: now,
  };
}

export function coordinate(raw: string, limit: number) {
  const value = raw.trim().replace(',', '.');
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return undefined;
  const number = Number(value);
  return Math.abs(number) <= limit ? number : undefined;
}

export function draftRecipient(draft: LocalDraft) {
  const username = draft.audience === 'public' ? '' : draft.username.trim().replace(/^@/, '').toLowerCase();
  if ((draft.audience === 'recipient' || username) && !inviteUsernameSchema.safeParse(username).success) {
    throw new Error('Nhập tên người dùng hợp lệ cho người nhận.');
  }
  return username;
}

export function draftContent(draft: LocalDraft) {
  const title = draft.title.trim();
  const message = draft.message.trim();
  if (!title || (!message && !draft.photo && !draft.audio)) throw new Error('Nhập tiêu đề và thêm lời nhắn, ảnh hoặc audio.');
  return { title, message };
}

export function draftDetails(draft: LocalDraft): { capsule: Draft; username: string } {
  const latitude = coordinate(draft.latitude, 90);
  const longitude = coordinate(draft.longitude, 180);
  const radius = Number(draft.radius);
  const username = draftRecipient(draft);
  const { title, message } = draftContent(draft);
  if (latitude === undefined || longitude === undefined) throw new Error('Chọn vị trí hiện tại hoặc nhập tọa độ hợp lệ.');
  if (!/^\d+$/.test(draft.radius.trim()) || radius < 20 || radius > 500) throw new Error('Chọn bán kính từ 20 đến 500 mét.');
  return {
    capsule: {
      id: draft.id, title, message, unlock_at: draft.unlockAt, radius_m: radius,
      center: { latitude, longitude }, visibility: draft.audience === 'public' ? 'public' : 'private',
      discovery_mode: draft.discovery,
    },
    username,
  };
}

export function selectUnlockDate(current: string, value: Date, mode: 'date' | 'time'): string {
  const next = new Date(current);
  if (mode === 'date') next.setFullYear(value.getFullYear(), value.getMonth(), value.getDate());
  else next.setHours(value.getHours(), value.getMinutes(), 0, 0);
  return next.toISOString();
}
