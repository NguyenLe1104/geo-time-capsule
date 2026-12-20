import { useQuery } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { listDrafts, watchDrafts } from '@/data/drafts';
import type { LocalDraft } from '@/domain/local-draft';
import { deliveryLabel } from '@/domain/mailbox';
import { useCapsuleSession } from './auth';
import { Cover } from './journal';
import { Action, Caption } from './ui';

export function HomeActions({ owner, focused }: { owner: string; focused: boolean }) {
  const { api } = useCapsuleSession();
  const [pending, setPending] = useState<LocalDraft>();
  const [unavailable, setUnavailable] = useState(false);
  useFocusEffect(useCallback(() => {
    const refresh = () => {
      try {
        setPending(listDrafts(owner).find(draft => !!draft.submission));
        setUnavailable(false);
      } catch {
        setPending(undefined);
        setUnavailable(true);
      }
    };
    refresh();
    return watchDrafts(owner, refresh);
  }, [owner]));

  // Only promote a known due item. Other pages remain accessible in the inbox.
  const inbox = useQuery({
    queryKey: ['inbox', null], queryFn: () => api.inboxPage(),
    enabled: focused && !pending, staleTime: 0,
  });
  const due = inbox.isSuccess && !inbox.isFetching && inbox.data.items.find(item => item.status === 'due');
  if (pending) return <Cover label={deliveryLabel(pending)} title={pending.title || 'Lần gửi trên máy'}>
    <Action label="Xem lần gửi" warm onPress={() => router.push({ pathname: '/create', params: { draftId: pending.id } })} />
  </Cover>;
  if (due) return <Cover label="Đã đến giờ · Cần xác nhận vị trí" title={due.title}>
    <Action label="Xem cách mở" warm onPress={() => router.push({ pathname: '/capsule/[id]', params: { id: due.capsule_id } })} />
  </Cover>;
  return <>
    <Cover label="Hộp thời gian" title="Gửi một kỷ niệm">
      <Action label="Chôn hộp mới" warm onPress={() => router.push('/create')} />
    </Cover>
    {unavailable && <Caption>Không đọc được bản nháp trên máy.</Caption>}
    {inbox.isError && <Action label="Thử tải lại Hộp đến" subtle onPress={() => void inbox.refetch()} />}
  </>;
}
