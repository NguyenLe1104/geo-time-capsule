import { fetch as expoFetch } from 'expo/fetch';
import { File } from 'expo-file-system';
import type { DiscoveryDocument } from 'expo-auth-session';
import { z } from 'zod';

import { env } from '@/core/config/env';
import { cardSchema, contentSchema, entrySchema, idSchema, inboxItemSchema, radarSchema, sendStateSchema, sentItemSchema, unlockSchema, uploadSchema, userSchema, type Draft, type Point } from '@/domain/capsule';
import {
  blockSchema, feedbackSchema, friendSchema, libraryFiltersSchema, librarySchema, noticesSchema, operatorUserSchema,
  profileInputSchema, profileSchema, type FriendAction, type LibraryFilters, type Notice, type ProfileInput, type Reaction,
} from '@/domain/community';
import { invitationSchema, inviteReceiptSchema } from '@/domain/invitation';
import { journeyRequestSchema, journeySummarySchema, type JourneyRequest } from '@/domain/journey';
import { meetupDetailSchema, meetupMemorySchema, meetupSchema, type MeetupNote, type MeetupRequest } from '@/domain/meetup';
import { listPageSchema, pagePath } from '@/domain/pagination';
import type { NotificationDevice } from '@/domain/notifications';
import { deletionReceiptSchema, deletionSchema, reportSchema, safetyResultSchema, type ReportReason } from '@/domain/safety';
import { accessToken, sessionRevision } from './session';

const messages: Record<string, string> = {
  rate_limited: 'Bạn đã gửi nhiều lời mời. Hãy đợi một phút rồi thử lại.',
  account_restricted: 'Tài khoản đang bị giới hạn gửi nội dung. Hãy liên hệ hỗ trợ.',
  account_deleted: 'Tài khoản đã yêu cầu xóa. Hãy đăng xuất hoặc đổi tài khoản.',
  unauthorized: 'Phiên hết hạn. Hãy đăng nhập lại.',
  not_found: 'Không tìm thấy hộp hoặc người nhận.',
  invalid_request: 'Kiểm tra dữ liệu đã nhập.',
  too_early: 'Chưa đến giờ mở hộp.',
  outside_radius: 'Bạn đang ngoài vùng mở. Dùng radar để tiến gần điểm chôn rồi thử lại.',
  invalid_location: 'GPS chưa đủ chính xác. Hãy bật vị trí chính xác, ra nơi thoáng rồi thử lại.',
  locked: 'Bạn cần mở hộp trước khi xem nội dung.',
  invalid_media: 'Tệp tải lên không hợp lệ hoặc chưa hoàn tất.',
  conflict: 'Dữ liệu đã thay đổi. Hãy kiểm tra rồi thử lại.',
  invite_expired: 'Lời mời đã hết hạn. Hãy xin người gửi một mã mới.',
  invite_revoked: 'Người gửi đã thu hồi lời mời.',
  invite_recipient_required: 'Lời mời cần người nhận hợp lệ. Hãy cập nhật và xác nhận tài khoản trước khi chôn.',
  journey_full: 'Mã QR đã đủ 50 người nhận.',
  journey_overlap: 'Các vùng mở bị chồng lên nhau. Hãy chọn điểm xa hơn hoặc giảm bán kính.',
  meetup_expired: 'Cuộc hẹn đã kết thúc.',
  meetup_not_ready: 'Hãy chờ cả hai chấp nhận và niêm phong lời nhắn.',
  meetup_same_point: 'Hai vùng hẹn quá gần nhau. Hãy chọn điểm xa hơn hoặc giảm bán kính.',
};

export class APIError extends Error {
  constructor(readonly code: string) {
    super(messages[code] ?? 'Máy chủ tạm thời gặp lỗi. Hãy thử lại.');
  }
}

// Bound token acquisition and response decoding too, even if native I/O ignores cancellation.
async function bounded<T>(signal: AbortSignal | undefined, limit: number, message: string,
  run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  if (signal?.aborted) throw new Error('Yêu cầu đã bị hủy.');
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const stopped = new Promise<never>((_, reject) => {
    controller.signal.addEventListener('abort', () => reject(new Error(
      signal?.aborted ? 'Yêu cầu đã bị hủy.' : message,
    )), { once: true });
  });
  signal?.addEventListener('abort', cancel);
  const timer = setTimeout(cancel, limit);
  try {
    return await Promise.race([stopped, run(controller.signal)]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}

// The session may have expired or already been revoked on another device.
// Send the random receipt in the body so it never appears in an access log.
export async function deletionConfirmed(receipt: string) {
  return bounded(undefined, 30_000, 'Quá thời gian kiểm tra trạng thái xóa tài khoản. Hãy thử lại.', async signal => {
    const response = await fetch(env.EXPO_PUBLIC_API_BASE_URL.replace(/\/$/, '') + '/v1/account/deletion/receipt', {
      signal,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ receipt: z.uuidv4().parse(receipt) }),
    });
    if (!response.ok) throw new APIError('unknown');
    const result: unknown = await response.json();
    return deletionReceiptSchema.parse(result).confirmed;
  });
}

export function createAPI(discovery: DiscoveryDocument) {
  const revision = sessionRevision();
  function assertSession() {
    if (sessionRevision() !== revision) throw new APIError('unauthorized');
  }
  function request<T>(path: string, schema: z.ZodType<T>, body?: object, signal?: AbortSignal) {
    const message = path === '/me' ? 'Quá thời gian tải tài khoản. Hãy thử lại.'
      : 'Quá thời gian chờ. Kiểm tra kết quả trước khi thử lại.';
    return bounded(signal, 30_000, message, active => perform(path, schema, body, active));
  }

  async function perform<T>(path: string, schema: z.ZodType<T>, body?: object, signal?: AbortSignal): Promise<T> {
    let previousToken: string | undefined;
    const send = async (force: boolean) => {
      assertSession();
      if (signal?.aborted) throw new Error('Yêu cầu đã bị hủy.');
      const token = await accessToken(discovery, force, previousToken);
      assertSession();
      if (signal?.aborted) throw new Error('Yêu cầu đã bị hủy.');
      if (!token) throw new APIError('unauthorized');
      previousToken = token;
      return fetch(env.EXPO_PUBLIC_API_BASE_URL.replace(/\/$/, '') + '/v1' + path, {
        signal,
        method: body ? 'POST' : 'GET',
        headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      }).catch(() => {
        throw new Error('Không thể kết nối máy chủ. Hãy kiểm tra mạng rồi thử lại.');
      });
    };
    let response = await send(false);
    if (response.status === 401) response = await send(true);
    assertSession();
    if (!response.ok) {
      const failure: unknown = await response.json().catch(() => null);
      assertSession();
      const details = z.object({ error: z.string() }).safeParse(failure);
      throw new APIError(details.success ? details.data.error : 'unknown');
    }
    const result: unknown = await response.json();
    assertSession();
    return schema.parse(result);
  }

  async function uploadMedia(path: string, kind: 'photo' | 'audio', uri: string, signal?: AbortSignal) {
    const ticket = await request(path + '/uploads', uploadSchema, { kind }, signal);
    const file = new File(uri);
    if (!file.size || file.size > (kind === 'photo' ? 8 : 3) * 1024 * 1024) {
      throw new Error('Tệp vượt giới hạn kích thước hoặc đã bị xóa.');
    }
    const form = new FormData();
    Object.entries(ticket.fields).forEach(([key, value]) => form.append(key, value));
    form.append('file', file, kind === 'photo' ? 'photo.jpg' : 'audio.m4a');
    assertSession();
    if (signal?.aborted) throw new Error('Yêu cầu đã bị hủy.');
    const uploaded = await bounded(signal, 90_000, 'Tải tệp quá lâu. Hãy thử lại.', active =>
      expoFetch(ticket.url, { method: 'POST', body: form, signal: active }));
    assertSession();
    if (!uploaded.ok) throw new Error('Tải tệp lên thất bại. Hãy thử lại.');
  }

  function me({ signal }: { signal?: AbortSignal } = {}) {
    return request('/me', userSchema, undefined, signal);
  }

  return {
    me,
    profile: () => request('/profile', profileSchema),
    saveProfile: (profile: ProfileInput) => request('/profile', safetyResultSchema, profileInputSchema.parse(profile)),
    blocks: () => request('/blocks', z.array(blockSchema)),
    unblock: (id: string) => request('/blocks/' + id + '/remove', safetyResultSchema, {}),
    friends: () => request('/friends', z.array(friendSchema)),
    requestFriend: (username: string) => request('/friends', safetyResultSchema, { username }),
    friendAction: (id: string, action: FriendAction) => request('/friends/' + id, safetyResultSchema, { action }),
    notices: (offset = 0) => request('/notices?offset=' + offset, noticesSchema),
    readNotice: (id: string, kind: Notice['kind']) => request('/notices/' + id + '/read', safetyResultSchema, { kind }),
    library: (filters: LibraryFilters, offset = 0) =>
      request('/library/search', librarySchema, { ...libraryFiltersSchema.parse(filters), offset }),
    feedback: (id: string) => request('/capsules/' + id + '/feedback', z.array(feedbackSchema)),
    react: (id: string, reaction: Reaction, message: string) =>
      request('/capsules/' + id + '/feedback', safetyResultSchema, { reaction, message }),
    clearReaction: (id: string) => request('/capsules/' + id + '/feedback/remove', safetyResultSchema, {}),
    reports: () => request('/operator/reports', z.array(reportSchema)),
    resolveReport: (id: string, decision: 'remove' | 'dismiss') =>
      request('/operator/reports/' + id + '/resolve', safetyResultSchema, { decision }),
    operatorUsers: (username: string) => request('/operator/users/search', z.array(operatorUserSchema), { username }),
    restrictUser: (id: string, restricted: boolean) =>
      request('/operator/users/' + id + '/restriction', safetyResultSchema, { restricted }),
    requestDeletion: (confirm: 'DELETE', receipt?: string) => request('/account/deletion', deletionSchema, { confirm, receipt }),
    reportCapsule: (id: string, reason: ReportReason) => request('/capsules/' + id + '/report', safetyResultSchema, { reason }),
    blockSender: (id: string) => request('/capsules/' + id + '/block', safetyResultSchema, {}),
    reportCrash: () => request('/diagnostics/crash', safetyResultSchema, {}),
    recipient: (username: string) => request('/recipients/' + encodeURIComponent(username), userSchema),
    create: (draft: Draft, signal?: AbortSignal) => request('/capsules', idSchema, draft, signal),
    discardDraft: (id: string) => request('/capsules/' + id + '/discard', idSchema, {}),
    sendState: (id: string, signal?: AbortSignal) => request('/capsules/' + id + '/send-state', sendStateSchema, undefined, signal),
    sentPage: (cursor?: string) => request(pagePath('/sent', cursor), listPageSchema(sentItemSchema)),
    createInvitation: (draft: Draft, code: string, expectedUsername?: string, signal?: AbortSignal) =>
      request('/invitations', idSchema, { ...draft, code, expected_username: expectedUsername }, signal),
    invitationsPage: (cursor?: string) => request(pagePath('/invitations', cursor), listPageSchema(invitationSchema)),
    invitations: () => request('/invitations', z.array(invitationSchema)),
    claimInvitation: (code: string) => request('/invitations/claim', inviteReceiptSchema, { code }),
    revokeInvitation: (id: string) => request('/invitations/' + id + '/revoke', idSchema, {}),
    renewInvitation: (id: string, code: string) => request('/invitations/' + id + '/renew', idSchema, { code }),
    publishInvitation: (id: string, recipientID: string) =>
      request('/invitations/' + id + '/publish', idSchema, { recipient_id: recipientID }),
    upload: (id: string, kind: 'photo' | 'audio', uri: string, signal?: AbortSignal) => uploadMedia('/capsules/' + id, kind, uri, signal),
    uploadMeetupAudio: (id: string, uri: string) => uploadMedia('/meetups/' + id, 'audio', uri),
    meetupMemories: () => request('/passport/meetups', z.array(meetupMemorySchema)),
    journeysPage: (cursor?: string) => request(pagePath('/journeys', cursor), listPageSchema(journeySummarySchema)),
    createJourney: (input: JourneyRequest) => request('/journeys', idSchema, journeyRequestSchema.parse(input)),
    revokeJourney: (id: string) => request('/journeys/' + id + '/revoke', idSchema, {}),
    publish: (id: string, signal?: AbortSignal) => request('/capsules/' + id + '/publish', idSchema, {}, signal),
    nearby: (point: Point) => request('/discovery/nearby', z.array(cardSchema), point),
    radar: (id: string, point: Point) => request('/capsules/' + id + '/radar', radarSchema, point),
    unlock: (id: string, sample: Point & { accuracy_m: number; observed_at: string }) =>
      request('/capsules/' + id + '/unlock', unlockSchema, sample),
    opening: (id: string) => request('/capsules/' + id + '/opening', inboxItemSchema),
    content: (id: string) => request('/capsules/' + id + '/content', contentSchema),
    inboxPage: (cursor?: string) => request(pagePath('/inbox', cursor), listPageSchema(inboxItemSchema)),
    meetups: () => request('/meetups', z.array(meetupSchema)),
    meetup: (id: string) => request('/meetups/' + id, meetupDetailSchema),
    createMeetup: (body: MeetupRequest) => request('/meetups', idSchema, body),
    acceptMeetup: (id: string) => request('/meetups/' + id + '/accept', idSchema, {}),
    sealMeetup: (id: string, note: MeetupNote) => request('/meetups/' + id + '/seal', idSchema, note),
    visitMeetup: (id: string, sample: Point & { accuracy_m: number; observed_at: string }) =>
      request('/meetups/' + id + '/visit', idSchema, sample),
    notificationDevice: (device: NotificationDevice, signal?: AbortSignal) =>
      request('/notification-device', z.object({ status: z.literal('ok') }), device, signal),
    passport: (cursor?: z.infer<typeof unlockSchema>) => {
      const query = cursor ? '?' + new URLSearchParams({ before: cursor.unlocked_at, capsule_id: cursor.capsule_id }) : '';
      return request('/passport' + query, z.array(entrySchema));
    },
  };
}

export type CapsuleAPI = ReturnType<typeof createAPI>;
