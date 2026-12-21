import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { router, useIsFocused } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { searchMemories, type Memory } from '@/domain/journal';
import { useCapsuleSession } from '@/presentation/auth';
import { MemoryTile } from '@/presentation/memories';
import { Icon, JournalLink } from '@/presentation/journal';
import { Action, Caption, Copy, Field, Loading, Page, Problem, Tabs, Title } from '@/presentation/ui';

function firstPage(): Memory | undefined { return undefined; }

export default function Passport() {
  const { api } = useCapsuleSession();
  const focused = useIsFocused();
  const [tab, setTab] = useState(0);
  const [search, setSearch] = useState('');
  const [grid, setGrid] = useState(true);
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
  const filtered = searchMemories(entries, search);
  const memory = tab === 1 ? shared : passport;
  return <Page cover>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ flex: 1 }}><Title>Hộ chiếu Ký ức</Title></View>
      {tab === 0 && <Pressable accessibilityRole="button" accessibilityLabel={grid ? 'Xem danh sách' : 'Xem lưới'}
        style={{ padding: 12 }} onPress={() => setGrid(!grid)}><Icon name={grid ? 'list' : 'grid'} /></Pressable>}
    </View>
    <Caption>Xem lại lời nhắn hoặc mở một kỷ niệm để bật nhắc hằng năm.</Caption>
    <Tabs labels={['Hộp thời gian', 'Cặp đôi']} selected={tab} onSelect={setTab} />
    {tab === 0 && entries.length > 0 && <Field accessibilityLabel="Tìm trong các hộp đã tải" placeholder="Tên kỷ niệm"
      value={search} onChangeText={setSearch} clearButtonMode="while-editing" />}
    <Action label={memory.isError ? 'Thử lại' : 'Cập nhật hộ chiếu'} subtle disabled={memory.isFetching}
      onPress={() => void memory.refetch()} />
    {memory.isFetching && <Loading />}
    <Problem error={memory.error} />
    {tab === 0 ? <>
      {passport.isSuccess && !entries.length && <Copy>Hộp đã mở sẽ xuất hiện tại đây sau khi đồng bộ.</Copy>}
      {passport.isSuccess && !!entries.length && !filtered.length && <Copy>Không tìm thấy trong các hộp đã tải.</Copy>}
      {passport.isSuccess && grid && <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 18 }}>
        {filtered.map((entry, i) => <MemoryTile key={entry.capsule_id} entry={entry} index={i} />)}
      </View>}
      {passport.isSuccess && !grid && filtered.map((entry) => <JournalLink key={entry.capsule_id} icon="book" label={entry.title}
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
