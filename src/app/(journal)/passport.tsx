import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { router, useIsFocused } from 'expo-router';
import { useState } from 'react';
import type { z } from 'zod';

import type { entrySchema } from '@/domain/capsule';
import { useCapsuleSession } from '@/presentation/auth';
import { JournalLink } from '@/presentation/journal';
import { Action, Caption, Copy, Loading, Page, Problem, Tabs, Title } from '@/presentation/ui';

function firstPage(): z.infer<typeof entrySchema> | undefined { return undefined; }

export default function Passport() {
  const { api } = useCapsuleSession();
  const focused = useIsFocused();
  const [tab, setTab] = useState(0);
  const passport = useInfiniteQuery({
    queryKey: ['passport'], enabled: focused && tab === 0,
    queryFn: ({ pageParam }) => api.passport(pageParam),
    refetchOnMount: 'always',
    initialPageParam: firstPage(),
    getNextPageParam: (last) => last.length === 40 ? last.at(-1) : undefined,
  });
  const shared = useQuery({
    queryKey: ['passport', 'meetups'], queryFn: api.meetupMemories, enabled: focused && tab === 1, refetchOnMount: 'always',
  });
  const entries = passport.data?.pages.flat() ?? [];
  const memory = tab === 1 ? shared : passport;
  return <Page cover>
    <Title>Hộ chiếu Ký ức</Title>
    <Caption>Xem lại lời nhắn hoặc mở một kỷ niệm để bật nhắc hằng năm.</Caption>
    <Tabs labels={['Hộp thời gian', 'Cặp đôi']} selected={tab} onSelect={setTab} />
    <Action label={memory.isError ? 'Thử lại' : 'Cập nhật hộ chiếu'} subtle disabled={memory.isFetching}
      onPress={() => void memory.refetch()} />
    {memory.isFetching && <Loading />}
    <Problem error={memory.error} />
    {tab === 0 ? <>
      {passport.isSuccess && !entries.length && <Copy>Hộp đã mở sẽ xuất hiện tại đây sau khi đồng bộ.</Copy>}
      {passport.isSuccess && entries.map((entry) => <JournalLink key={entry.capsule_id} icon="book" label={entry.title}
        detail={new Date(entry.unlocked_at).toLocaleString('vi-VN')}
        onPress={() => router.push({ pathname: '/capsule/[id]', params: { id: entry.capsule_id } })} />)}
      {passport.hasNextPage && <Action label="Xem thêm" onPress={() => void passport.fetchNextPage()} disabled={passport.isFetchingNextPage} />}
    </> : <>
      {shared.isSuccess && !shared.data.length && <Copy>Cuộc hẹn sẽ được lưu ở đây sau khi cả hai đã ghé.</Copy>}
      {shared.isSuccess && shared.data.map((entry) => <JournalLink key={entry.meetup_id} icon="date" warm
        label={'Hẹn với @' + entry.partner_username} detail={new Date(entry.opened_at).toLocaleString('vi-VN')}
        onPress={() => router.push({ pathname: '/meetups/[id]', params: { id: entry.meetup_id } })} />)}
      <Action label="Tạo cuộc hẹn mới" onPress={() => router.push('/meetups/new')} />
    </>}
  </Page>;
}
