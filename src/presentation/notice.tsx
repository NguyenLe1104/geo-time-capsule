import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';

import type { Notice } from '@/domain/community';
import { useCapsuleSession } from './auth';
import { JournalLink, Stamp } from './journal';
import { Action, Caption, Group, Heading, Loading, Problem } from './ui';

export const noticesKey = ['inbox', 'notices'];

export function NoticeLink({ focused }: { focused: boolean }) {
  const { api } = useCapsuleSession();
  const firstPage = useQuery({
    queryKey: [...noticesKey, 0], queryFn: () => api.notices(0),
    enabled: focused, staleTime: 0, refetchInterval: 60_000,
  });
  const unread = firstPage.data?.unread;
  return <JournalLink tile icon="inbox" label="Thông báo" warm={!!unread}
    detail={unread ? unread + ' chưa đọc' : undefined} onPress={() => router.push('/notifications')} />;
}

export function NoticeCard({ item }: { item: Notice }) {
  const { api } = useCapsuleSession();
  const client = useQueryClient();
  const read = useMutation({
    mutationFn: () => api.readNotice(item.capsule_id, item.kind),
    onSuccess: () => { void client.invalidateQueries({ queryKey: noticesKey }); },
  });
  function open() {
    router.push({ pathname: '/capsule/[id]', params: { id: item.capsule_id } });
  }
  return <Group>
    {item.read ? <Caption>Đã đọc</Caption> : <Stamp>Chưa đọc</Stamp>}
    <Heading>{item.title}</Heading>
    <Caption>{item.kind === 'new' ? 'Hộp mới' : 'Đã đến giờ mở'} · {new Date(item.occurred_at).toLocaleString('vi-VN')}</Caption>
    <Action label="Xem hộp" subtle={item.read} disabled={read.isPending}
      onPress={() => item.read ? open() : read.mutate(undefined, { onSuccess: open })} />
    {!item.read && <Action label="Đánh dấu đã đọc" subtle disabled={read.isPending} onPress={() => read.mutate()} />}
    {read.isPending && <Loading />}
    <Problem error={read.error} />
  </Group>;
}
