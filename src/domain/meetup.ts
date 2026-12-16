import { z } from 'zod';

import { pointSchema } from './capsule';

export const meetupSchema = z.object({
  id: z.uuid(),
  partner_username: z.string(),
  is_creator: z.boolean(),
  starts_at: z.iso.datetime({ offset: true }),
  ends_at: z.iso.datetime({ offset: true }),
  state: z.enum(['pending', 'sealing', 'scheduled', 'ready', 'waiting', 'opened', 'expired']),
  sealed: z.boolean(),
  partner_sealed: z.boolean(),
  visited: z.boolean(),
  partner_visited: z.boolean(),
});

export const meetupMemorySchema = z.object({
  meetup_id: z.uuid(),
  partner_username: z.string(),
  opened_at: z.iso.datetime({ offset: true }),
});

export type MeetupMemory = z.infer<typeof meetupMemorySchema>;

export const meetupDetailSchema = meetupSchema.extend({
  center: pointSchema.optional(),
  radius_m: z.number().int().min(20).max(500).optional(),
  message: z.string().min(1).optional(),
  my_message: z.string().min(1).optional(),
  opened_at: z.iso.datetime({ offset: true }).optional(),
  audio_url: z.url().optional(),
  my_audio_url: z.url().optional(),
}).refine((detail) => (detail.state === 'opened') === (detail.message !== undefined)
  && (detail.state === 'opened' || [detail.opened_at, detail.my_message, detail.audio_url, detail.my_audio_url].every(v => v === undefined))
  && detail.sealed === (detail.center !== undefined) && detail.sealed === (detail.radius_m !== undefined));

export type Meetup = z.infer<typeof meetupSchema>;
export type MeetupDetail = z.infer<typeof meetupDetailSchema>;
export type MeetupRequest = Pick<Meetup, 'id' | 'starts_at' | 'ends_at'> & { partner_id: string };
export type MeetupNote = Required<Pick<MeetupDetail, 'center' | 'radius_m' | 'message'>> & { audio?: boolean };
