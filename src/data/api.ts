import { fetch as expoFetch } from 'expo/fetch';
import { File } from 'expo-file-system';
import type { DiscoveryDocument } from 'expo-auth-session';
import { z } from 'zod';

import { env } from '@/core/config/env';
import { cardSchema, contentSchema, entrySchema, idSchema, inboxItemSchema, radarSchema, sendStateSchema, sentItemSchema, unlockSchema, uploadSchema, userSchema, type Draft, type Point } from '@/domain/capsule';
import { invitationSchema, inviteReceiptSchema } from '@/domain/invitation';
import { accessToken, sessionRevision } from './session';

const messages: Record<string, string> = {
  unauthorized: 'Phiên hết hạn. Hãy đăng nhập lại.',
  not_found: 'Không tìm thấy hộp hoặc người nhận.',
  invalid_request: 'Kiểm tra dữ liệu đã nhập.',
  too_early: 'Chưa đến giờ mở hộp.',
  outside_radius: 'Hãy tiến gần hộp thêm một chút.',
  invalid_location: 'GPS chưa đủ chính xác. Hãy lấy lại vị trí ngoài trời.',
  locked: 'Bạn cần mở hộp trước khi xem nội dung.',
  invalid_media: 'Tệp tải lên không hợp lệ hoặc chưa hoàn tất.',
  conflict: 'Dữ liệu đã thay đổi. Hãy kiểm tra rồi thử lại.',
  invite_expired: 'Lời mời đã hết hạn. Hãy xin người gửi một mã mới.',
  invite_revoked: 'Người gửi đã thu hồi lời mời.',
  invite_recipient_required: 'Lời mời cần người nhận hợp lệ. Hãy cập nhật và xác nhận tài khoản trước khi chôn.',
};

export class APIError extends Error {
  constructor(readonly code: string) {
    super(messages[code] ?? 'Máy chủ tạm thời gặp lỗi. Hãy thử lại.');
  }
}

export function createAPI(discovery: DiscoveryDocument) {
  const revision = sessionRevision();
  function assertSession() {
    if (sessionRevision() !== revision) throw new APIError('unauthorized');
  }
  async function request<T>(path: string, schema: z.ZodType<T>, body?: object): Promise<T> {
    const send = async (force: boolean) => {
      assertSession();
      const token = await accessToken(discovery, force);
      assertSession();
      if (!token) throw new APIError('unauthorized');
      return fetch(env.EXPO_PUBLIC_API_BASE_URL.replace(/\/$/, '') + '/v1' + path, {
        method: body ? 'POST' : 'GET',
        headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      }).catch(() => {
        throw new Error('Không thể kết nối máy chủ. Hãy kiểm tra mạng rồi thử lại.');
      });
    };
    let response = await send(false);
    if (response.status === 401) response = await send(true);
    if (!response.ok) {
      const failure: unknown = await response.json().catch(() => null);
      const details = z.object({ error: z.string() }).safeParse(failure);
      throw new APIError(details.success ? details.data.error : 'unknown');
    }
    return schema.parse(await response.json());
  }

  return {
    me: () => request('/me', userSchema),
    recipient: (username: string) => request('/recipients/' + encodeURIComponent(username), userSchema),
    create: (draft: Draft) => request('/capsules', idSchema, draft),
    discardDraft: (id: string) => request('/capsules/' + id + '/discard', idSchema, {}),
    sendState: (id: string) => request('/capsules/' + id + '/send-state', sendStateSchema),
    sent: () => request('/sent', z.array(sentItemSchema)),
    createInvitation: (draft: Draft, code: string, expectedUsername?: string) =>
      request('/invitations', idSchema, { ...draft, code, expected_username: expectedUsername }),
    invitations: () => request('/invitations', z.array(invitationSchema)),
    claimInvitation: (code: string) => request('/invitations/claim', inviteReceiptSchema, { code }),
    revokeInvitation: (id: string) => request('/invitations/' + id + '/revoke', idSchema, {}),
    renewInvitation: (id: string, code: string) => request('/invitations/' + id + '/renew', idSchema, { code }),
    publishInvitation: (id: string, recipientID: string) =>
      request('/invitations/' + id + '/publish', idSchema, { recipient_id: recipientID }),
    upload: async (id: string, kind: 'photo' | 'audio', uri: string) => {
      const ticket = await request('/capsules/' + id + '/uploads', uploadSchema, { kind });
      const file = new File(uri);
      if (!file.size || file.size > (kind === 'photo' ? 8 : 3) * 1024 * 1024) {
        throw new Error('Tệp vượt giới hạn kích thước hoặc đã bị xóa.');
      }
      const form = new FormData();
      Object.entries(ticket.fields).forEach(([key, value]) => form.append(key, value));
      form.append('file', file, kind === 'photo' ? 'photo.jpg' : 'audio.m4a');
      assertSession();
      const uploaded = await expoFetch(ticket.url, { method: 'POST', body: form });
      if (!uploaded.ok) throw new Error('Tải tệp lên thất bại. Hãy thử lại.');
    },
    publish: (id: string) => request('/capsules/' + id + '/publish', idSchema, {}),
    nearby: (point: Point) => request('/discovery/nearby', z.array(cardSchema), point),
    radar: (id: string, point: Point) => request('/capsules/' + id + '/radar', radarSchema, point),
    unlock: (id: string, sample: Point & { accuracy_m: number; observed_at: string }) =>
      request('/capsules/' + id + '/unlock', unlockSchema, sample),
    content: (id: string) => request('/capsules/' + id + '/content', contentSchema),
    inbox: () => request('/inbox', z.array(inboxItemSchema)),
    passport: (cursor?: z.infer<typeof unlockSchema>) => {
      const query = cursor ? '?' + new URLSearchParams({ before: cursor.unlocked_at, capsule_id: cursor.capsule_id }) : '';
      return request('/passport' + query, z.array(entrySchema));
    },
  };
}

export type CapsuleAPI = ReturnType<typeof createAPI>;
