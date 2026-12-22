import { useQuery } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { listDrafts, watchDrafts } from '@/data/drafts';
import { waitingMail } from '@/domain/journal';
import type { LocalDraft } from '@/domain/local-draft';
import { deliveryLabel, inboxLabels } from '@/domain/mailbox';
import { useCapsuleSession } from './auth';
import { FirstSteps } from './first-steps';
import { Cover } from './journal';
import { HomeJournal, MailRow } from './memories';
import { Action, Caption, Heading } from './ui';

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

  // Never promote a waiting item until a fresh page confirms its server status.
  const inbox = useQuery({
    queryKey: ['inbox', null], queryFn: () => api.inboxPage(),
    enabled: focused && !pending, staleTime: 0,
  });
  if (pending) return <Cover label={deliveryLabel(pending)} title={pending.title || 'Lần gửi trên máy'}>
    <Action label="Xem lần gửi" warm onPress={() => router.push({ pathname: '/create', params: { draftId: pending.id } })} />
  </Cover>;
  const waiting = inbox.isSuccess && !inbox.isFetching ? waitingMail(inbox.data.items) : [];
  return <HomeJournal focused={focused} fallback={
    <Cover label="Hộp thời gian" title="Gửi một kỷ niệm">
      <Action label="Chôn hộp mới" onPress={() => router.push('/create')} />
    </Cover>
  }>
    {unavailable && <Caption>Không đọc được bản nháp trên máy.</Caption>}
    {inbox.isSuccess && !inbox.isFetching && !inbox.data.items.length && <FirstSteps key={owner} owner={owner} />}
    {inbox.isLoading && <Caption>Đang tải Hộp đến…</Caption>}
    {inbox.isError && <Caption>Chưa tải được Hộp đến. Kiểm tra kết nối mạng rồi thử lại.</Caption>}
    {inbox.isError && <Action label="Thử tải lại Hộp đến" subtle onPress={() => void inbox.refetch()} />}
    {!!waiting.length && <Heading>Đang chờ bạn</Heading>}
    {waiting.map(item => <MailRow compact key={item.capsule_id} item={item} label={inboxLabels[item.status].action}
      onPress={() => router.push({ pathname: '/capsule/[id]', params: { id: item.capsule_id } })} />)}
  </HomeJournal>;
}
