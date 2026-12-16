import { z } from 'zod';

import { pointSchema } from './capsule';

const kindSchema = z.enum(['group', 'trail', 'venue']);
const timestamp = z.iso.datetime({ offset: true });
const stopSchema = z.object({
  center: pointSchema.refine(p => Math.abs(p.latitude) <= 90 && Math.abs(p.longitude) <= 180),
  radius_m: z.int().min(20).max(500),
  message: z.string().trim().min(1).max(1500),
});

export const journeyRequestSchema = z.object({
  id: z.uuidv4(), kind: kindSchema, title: z.string().trim().min(1).max(80),
  unlock_at: timestamp, recipient_ids: z.array(z.uuid()).max(12),
  stops: z.array(stopSchema).min(1).max(3), code: z.uuidv4().optional(),
}).refine(({ id, kind, recipient_ids: ids, stops, code }) => {
  if (new Set(ids.map(id => id.toLowerCase())).size !== ids.length) return false;
  if (kind === 'venue') return ids.length === 0 && stops.length === 1 && !!code && code.toLowerCase() !== id.toLowerCase();
  if (code !== undefined) return false;
  if (kind === 'group') return ids.length >= 2 && stops.length === 1;
  return ids.length === 1 && stops.length >= 2;
});

export const journeySummarySchema = z.object({
  id: z.uuid(), kind: kindSchema, title: z.string(), unlock_at: timestamp,
  steps: z.int().min(1).max(3), claimed: z.int().nonnegative(),
  found: z.int().nonnegative(), opened: z.int().nonnegative(),
  expires_at: timestamp.optional(), revoked: z.boolean(),
}).refine(item => item.opened <= item.found && item.found <= item.claimed);

export type JourneyStop = z.infer<typeof stopSchema>;
export type JourneyRequest = z.infer<typeof journeyRequestSchema>;
export type JourneySummary = z.infer<typeof journeySummarySchema>;
