import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { APIError } from '@/data/api';
import { hasQueuedDrafts, listDrafts, watchDrafts } from '@/data/drafts';
import { confirmDelivery, pauseDelivery, sendQueuedDraft } from '@/data/outbox';
import type { LocalDraft } from '@/domain/local-draft';
import { nextDelivery } from '@/domain/outbox';
import { useCapsuleSession } from './auth';
import { Action, Caption, Copy, Loading, Problem } from './ui';

// One worker lives under this session's QueryClient, independent of navigation.
export function OutboxSync() {
  const { api, outboxSignal } = useCapsuleSession();
  const query = useQueryClient();
  const profile = useQuery({
    queryKey: ['profile'], queryFn: api.me,
    refetchInterval: ({ state }) => state.status === 'error' && !state.data && state.errorUpdateCount < 4
      && hasQueuedDrafts() ? 15_000 : false,
  });
  const owner = profile.data?.id;
  const { mutateAsync: send } = useMutation({
    mutationFn: ({ owner, id, signal }: { owner: string; id: string; signal: AbortSignal }) =>
      sendQueuedDraft(api, owner, id, signal),
    retry: false, networkMode: 'always',
    onSuccess: (sent) => {
      if (!sent || outboxSignal.aborted) return;
      const keys = sent === 'owner-changed' ? ['profile'] : ['nearby', 'sent', 'invitations', 'inbox'];
      for (const key of keys) void query.invalidateQueries({ queryKey: [key] });
    },
  });

  useEffect(() => {
    if (!owner || outboxSignal.aborted) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running: AbortController | undefined;
    let mounted = true;
    function suspend() {
      clearTimeout(timer);
      running?.abort();
    }
    function schedule() {
      clearTimeout(timer);
      if (!mounted || !owner || running || outboxSignal.aborted || AppState.currentState !== 'active') return;
      const next = nextDelivery(listDrafts(owner), owner);
      if (!next) return;
      timer = setTimeout(async () => {
        if (!mounted || outboxSignal.aborted || AppState.currentState !== 'active') return;
        running = new AbortController();
        try {
          if (await send({ owner, id: next.id, signal: running.signal }) === 'owner-changed') return;
        } catch {
          // If local storage or a draft lock failed, wait for a user action or foreground.
          return;
        } finally {
          running = undefined;
        }
        schedule();
      }, Math.max(0, next.nextAt - Date.now()));
    }
    const unwatch = watchDrafts(owner, schedule);
    const app = AppState.addEventListener('change', (state) => state === 'active' ? schedule() : suspend());
    outboxSignal.addEventListener('abort', suspend);
    schedule();
    return () => {
      mounted = false;
      suspend();
      app.remove();
      unwatch();
      outboxSignal.removeEventListener('abort', suspend);
    };
  }, [owner, outboxSignal, send]);
  return null;
}

export function DeliveryControls({ owner, draft }: { owner: string; draft: LocalDraft }) {
  const [error, setError] = useState<unknown>();
  const { submission, delivery } = draft;
  if (!submission) return null;
  const queued = delivery?.status === 'queued';
  const pending = queued && !delivery.nextAt;
  function change(pause: boolean) {
    if (!submission) return;
    try {
      if (pause) pauseDelivery(owner, draft.id);
      else confirmDelivery(owner, draft, submission);
      setError(null);
    } catch {
      setError(new Error('Chưa cập nhật được lần gửi. Hãy mở lại bản nháp.'));
    }
  }
  return <>
    {pending && <><Copy>Đang chờ gửi…</Copy><Loading /></>}
    {queued && !pending && <Copy>Gửi chưa xong. Tự thử lại lúc {new Date(delivery.nextAt).toLocaleTimeString('vi-VN')} khi ứng dụng đang mở.</Copy>}
    {delivery?.status === 'paused' && <Copy>Đã tạm dừng. Nếu máy chủ đã nhận yêu cầu, hộp vẫn có thể đã được chôn.</Copy>}
    {delivery?.status === 'failed' && <>
      <Copy>Đã dừng gửi tự động. Bản nháp vẫn còn trên máy.</Copy>
      <Problem error={delivery.error === 'network' ? new Error('Hãy kiểm tra mạng rồi thử lại.') : new APIError(delivery.error ?? 'unknown')} />
    </>}
    {!delivery && <Caption>Lần gửi này cần xác nhận lại. Sau khi xác nhận, ứng dụng sẽ tự thử lại nếu mất mạng.</Caption>}
    {!pending && <Action label="Kiểm tra và gửi lại" onPress={() => change(false)} />}
    {queued && <Action label="Tạm dừng gửi" subtle onPress={() => change(true)} />}
    <Problem error={error} />
  </>;
}
