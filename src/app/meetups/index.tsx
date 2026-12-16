import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';

import { useCapsuleSession } from '@/presentation/auth';
import { MeetupSchedule, meetupStatus, useMeetupFocus } from '@/presentation/meetup';
import { Stamp } from '@/presentation/journal';
import { Action, Copy, Group, Heading, Loading, Page, Problem } from '@/presentation/ui';

export default function Meetups() {
  const { api } = useCapsuleSession();
  const focused = useMeetupFocus();
  const list = useQuery({
    queryKey: ['meetups'], queryFn: api.meetups, enabled: focused,
    staleTime: 0, refetchInterval: 15_000,
  });

  return <Page>
    <Action label="Tạo cuộc hẹn" onPress={() => router.push('/meetups/new')} />
    <Action label={list.isError ? 'Thử lại' : 'Cập nhật danh sách'} subtle
      disabled={list.isFetching} onPress={() => void list.refetch()} />
    {list.isFetching && <Loading />}
    <Problem error={list.error} />
    {list.data?.length === 0 && <Copy>Chưa có cuộc hẹn. Mời một người bạn, mỗi người chọn một nơi và để lại lời nhắn cho nhau.</Copy>}
    {list.data?.map((item) => <Group key={item.id}>
      <Stamp>{meetupStatus(item)}</Stamp>
      <Heading>@{item.partner_username}</Heading>
      <MeetupSchedule meetup={item} />
      <Action label={item.state === 'opened' ? 'Đọc lời nhắn' : 'Xem cuộc hẹn'} subtle
        onPress={() => router.push({ pathname: '/meetups/[id]', params: { id: item.id } })} />
    </Group>)}
  </Page>;
}
