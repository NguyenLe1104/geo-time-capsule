import { z } from 'zod';

export const deletionReceiptSchema = z.strictObject({ confirmed: z.boolean() });
export const deletionSchema = z.strictObject({ status: z.literal('pending') });
export const safetyResultSchema = z.strictObject({ status: z.literal('ok') });
export const reportReasonSchema = z.enum(['spam', 'abuse', 'other']);
export type ReportReason = z.infer<typeof reportReasonSchema>;
export const reportSchema = z.strictObject({
  id: z.uuid(),
  capsule_id: z.uuid(),
  reason: reportReasonSchema,
  created_at: z.iso.datetime({ offset: true }),
});
