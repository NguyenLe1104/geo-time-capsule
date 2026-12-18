import { z } from 'zod';

import { inboxItemSchema, userSchema } from './capsule';
import { reportSchema } from './safety';

const avatarSchema = z.enum(['leaf', 'sun', 'moon', 'star', 'heart', 'wave']);
const displayName = z.string().trim().refine(value => Array.from(value).length >= 1 && Array.from(value).length <= 60);
const timestamp = z.iso.datetime({ offset: true });
const nextOffset = z.number().int().nonnegative().nullable();

export const profileInputSchema = z.strictObject({
  display_name: displayName, avatar: avatarSchema,
  profile_visibility: z.enum(['friends', 'private']), allow_requests: z.boolean(),
});
export const profileSchema = userSchema.extend({
  ...profileInputSchema.shape, operator: z.boolean(), restricted: z.boolean(),
});
export const blockSchema = z.strictObject({
  id: z.uuid(), username: z.string(), blocked_at: timestamp.nullable(),
});
export const friendSchema = userSchema.extend({
  status: z.enum(['incoming', 'outgoing', 'friends']),
  display_name: displayName.optional(), avatar: avatarSchema.optional(),
});
export const friendActionSchema = z.enum(['accept', 'decline', 'cancel', 'remove', 'block']);
const noticeSchema = z.strictObject({
  capsule_id: z.uuid(), title: z.string(), kind: z.enum(['new', 'due']), occurred_at: timestamp, read: z.boolean(),
});
export const noticesSchema = z.strictObject({
  items: z.array(noticeSchema), next_offset: nextOffset, unread: z.number().int().nonnegative(),
});
export const libraryFiltersSchema = z.strictObject({
  folder: z.enum(['inbox', 'sent']), query: z.string().optional(), username: z.string().optional(),
  status: inboxItemSchema.shape.status.optional(), order: z.enum(['newest', 'oldest']),
});
const libraryItemSchema = inboxItemSchema.extend({ username: z.string() });
export const librarySchema = z.strictObject({ items: z.array(libraryItemSchema), next_offset: nextOffset });
const reactionSchema = z.enum(['heart', 'smile', 'wow', 'thanks']);
export const feedbackSchema = z.strictObject({
  username: z.string(), reaction: reactionSchema, message: z.string(), updated_at: timestamp,
});
export const operatorUserSchema = userSchema.extend({ restricted: z.boolean() });

export type Avatar = z.infer<typeof avatarSchema>;
export type Profile = z.infer<typeof profileSchema>;
export type ProfileInput = z.infer<typeof profileInputSchema>;
export type Friend = z.infer<typeof friendSchema>;
export type FriendAction = z.infer<typeof friendActionSchema>;
export type Notice = z.infer<typeof noticeSchema>;
export type LibraryFilters = z.infer<typeof libraryFiltersSchema>;
export type LibraryItem = z.infer<typeof libraryItemSchema>;
export type Reaction = z.infer<typeof reactionSchema>;
export type Feedback = z.infer<typeof feedbackSchema>;
export type OperatorUser = z.infer<typeof operatorUserSchema>;
export type Report = z.infer<typeof reportSchema>;
