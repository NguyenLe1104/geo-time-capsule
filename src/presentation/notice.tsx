import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';

import { Pressable, Text } from 'react-native';

import type { Notice } from '@/domain/community';
import { useCapsuleSession } from './auth';
import { Icon, Stamp } from './journal';
import { Action, Caption, Group, Heading, Loading, Problem, palette } from './ui';

export const noticesKey = ['inbox', 'notices'];

export function NoticeLink({ focused }: { focused: boolean }) {
  const { api } = useCapsuleSession();
  const firstPage = useQuery({
    queryKey: [...noticesKey, 0], queryFn: () => api.notices(0),
    enabled: focused, staleTime: 0, refetchInterval: 60_000,
  });
  const unread = !firstPage.error && firstPage.data?.unread;
  return <Pressable accessibilityRole="button" accessibilityLabel={unread ? 'Thông báo, ' + unread + ' chưa đọc' : 'Thông báo'}
    style={{ padding: 13, backgroundColor: palette.mint, borderRadius: 25 }} onPress={() => router.push('/notifications')}>
    <Icon name="bell" />
    {!!unread && <Text style={{ position: 'absolute', right: -3, top: -4, borderRadius: 10, paddingHorizontal: 5,
      backgroundColor: palette.clay, color: palette.white, fontSize: 12 }}>{unread > 99 ? '99+' : unread}</Text>}
  </Pressable>;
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
