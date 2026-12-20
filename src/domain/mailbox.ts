import type { InboxItem } from './capsule';
import type { LocalDraft } from './local-draft';

export const inboxLabels = {
  opened: { stamp: 'Đã mở', action: 'Đọc lại' },
  due: { stamp: 'Đã đến giờ · Cần xác nhận vị trí', action: 'Xem cách mở' },
  not_due: { stamp: 'Chưa đến giờ', action: 'Xem giờ hẹn' },
} satisfies Record<InboxItem['status'], { stamp: string; action: string }>;

export function deliveryLabel(draft: LocalDraft) {
  if (!draft.submission) return 'Đang soạn';
  switch (draft.delivery?.status) {
    case 'paused': return 'Đã tạm dừng';
    case 'failed': return 'Cần kiểm tra lại';
    case 'queued': return draft.delivery.nextAt ? 'Đang chờ gửi lại' : 'Đang chờ gửi';
    default: return 'Cần xác nhận lại';
  }
}

export function noticeSummary(unread: number, count: number, previous: boolean) {
  if (!count) return previous ? 'Trang này không còn thông báo.' : 'Chưa có thông báo.';
  return unread ? unread + ' thông báo chưa đọc' : 'Bạn đã đọc hết thông báo';
}
