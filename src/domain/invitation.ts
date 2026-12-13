import { z } from 'zod';

import { cardSchema, pointSchema, userSchema } from './capsule';

export const inviteScheme = 'com.geotimecapsule.app:';
export const inviteCodeSchema = z.uuidv4();
export const inviteUsernameSchema = z.string().regex(/^[a-z0-9][a-z0-9_.-]{0,63}$/);
export const invitationSchema = z.object({
  capsule_id: z.uuid(),
  title: z.string(),
  expires_at: z.iso.datetime({ offset: true }),
  unlock_at: cardSchema.shape.unlock_at,
  center: pointSchema,
  radius_m: cardSchema.shape.radius_m,
  discovery_mode: cardSchema.shape.discovery_mode,
  status: z.enum(['pending', 'claimed', 'expired', 'revoked']),
  expected_username: inviteUsernameSchema.optional(),
  claimant: userSchema.optional(),
});
export const inviteReceiptSchema = z.object({ published: z.boolean() });
export type Invitation = z.infer<typeof invitationSchema>;

export function parseInviteCode(input: unknown): string | undefined {
  if (typeof input !== 'string') return undefined;
  let candidate = input.trim().toLowerCase();
  if (!inviteCodeSchema.safeParse(candidate).success) {
    try {
      const url = new URL(input.trim(), inviteScheme + '//app');
      const native = url.protocol === inviteScheme && (url.hostname === 'invite' || url.pathname === '/invite');
      const web = url.protocol === 'https:' && url.pathname === '/invite';
      candidate = (native ? url.searchParams.get('code') : web ? url.hash.slice(1) : '')?.toLowerCase() ?? '';
    } catch {
      return undefined;
    }
  }
  return inviteCodeSchema.safeParse(candidate).success ? candidate : undefined;
}

export function invitationLink(code: string, httpsOrigin?: string): string {
  if (!httpsOrigin) return inviteScheme + '//invite?code=' + code;
  const link = new URL('/invite', httpsOrigin);
  link.hash = code;
  return link.toString();
}
