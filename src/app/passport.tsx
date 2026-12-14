import { useInfiniteQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCapsuleSession } from '@/presentation/auth';
import { Action, Copy, Group, Loading, Page, Problem, Title } from '@/presentation/ui';
import { entrySchema } from '@/domain/capsule';
import type { z } from 'zod';

export default function Passport() {
  const { api } = useCapsuleSession();
  const passport = useInfiniteQuery({
    queryKey: ['passport'],
    queryFn: ({ pageParam }) => api.passport(pageParam),
    refetchOnMount: 'always',
    initialPageParam: undefined as z.infer<typeof entrySchema> | undefined,
    getNextPageParam: (last) => last.length === 40 ? last.at(-1) : undefined,
  });
  const entries = passport.data?.pages.flat() ?? [];
  return <Page>
    <Title>Hộ chiếu Ký ức</Title>
    <Action label="Cập nhật hộ chiếu" subtle onPress={() => void passport.refetch()} />
    {passport.isFetching && <Loading />}
    <Problem error={passport.error} />
    {passport.isSuccess && !entries.length && <Copy>Hộp đã mở sẽ xuất hiện tại đây sau khi đồng bộ.</Copy>}
    {entries.map((entry) => <Group key={entry.capsule_id}>
      <Copy>{entry.title}</Copy>
      <Copy>{new Date(entry.unlocked_at).toLocaleString('vi-VN')}</Copy>
      <Action label="Xem kỷ niệm" subtle onPress={() => router.push({ pathname: '/capsule/[id]', params: { id: entry.capsule_id } })} />
    </Group>)}
    {passport.hasNextPage && <Action label="Xem thêm" onPress={() => void passport.fetchNextPage()} disabled={passport.isFetchingNextPage} />}
  </Page>;
}
