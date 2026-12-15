import { useQuery } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { useCapsuleSession } from '@/presentation/auth';
import { JournalLink } from '@/presentation/journal';
import { JourneyCard } from '@/presentation/journey-card';
import { Action, Caption, Heading, Loading, Page, Problem } from '@/presentation/ui';

export default function Journeys() {
  const { api } = useCapsuleSession();
  const profile = useQuery({ queryKey: ['profile'], queryFn: api.me });
  const list = useQuery({ queryKey: ['journeys'], queryFn: api.journeys });
  const refresh = list.refetch;
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));
  return <Page>
    <Heading>Chọn cách gửi</Heading>
    <JournalLink icon="inbox" label="Hộp nhóm" detail="Một nơi cho 2–12 người"
      onPress={() => router.push({ pathname: '/journeys/new', params: { kind: 'group' } })} />
    <JournalLink icon="route" label="Chuỗi điểm" detail="Mở lần lượt 2 hoặc 3 chặng" warm
      onPress={() => router.push({ pathname: '/journeys/new', params: { kind: 'trail' } })} />
    <JournalLink icon="qr" label="Mã QR cho quán hoặc CLB" detail="Tối đa 50 người nhận trong 7 ngày"
      onPress={() => router.push({ pathname: '/journeys/new', params: { kind: 'venue' } })} />
    <Heading>Đã tạo</Heading>
    <Caption>Số lượt tính theo tài khoản. Tìm thấy khi ở gần hoặc dùng radar. Hoàn tất khi mở chặng cuối.</Caption>
    <Action label={list.isError || profile.isError ? 'Thử lại' : 'Cập nhật thống kê'} subtle disabled={list.isFetching}
      onPress={() => void Promise.all([list.refetch(), profile.refetch()])} />
    {(list.isFetching || profile.isPending) && <Loading />}
    <Problem error={list.error ?? profile.error} />
    {!list.isError && !profile.isError && profile.data && list.data?.map((item) =>
      <JourneyCard key={item.id} item={item} owner={profile.data.id} updatedAt={list.dataUpdatedAt} />)}
    {list.data?.length === 0 && <Caption>Hành trình đầu tiên của bạn sẽ hiện ở đây.</Caption>}
  </Page>;
}
