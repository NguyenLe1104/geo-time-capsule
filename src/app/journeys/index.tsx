import { useQuery } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { useCapsuleSession } from '@/presentation/auth';
import { JournalLink } from '@/presentation/journal';
import { JourneyCard } from '@/presentation/journey-card';
import { PageControls, useListPage } from '@/presentation/list-pages';
import { Action, Caption, Heading, Loading, Page, Problem } from '@/presentation/ui';

export default function Journeys() {
  const { api } = useCapsuleSession();
  const profile = useQuery({ queryKey: ['profile'], queryFn: api.me });
  const { items, page, query: list, update } = useListPage('journeys', api.journeysPage);
  const refresh = list.refetch;
  useFocusEffect(useCallback(() => { void refresh({ cancelRefetch: false }); }, [refresh]));
  const error = list.error ?? profile.error;
  const reload = update('Cập nhật thống kê', error);
  return <Page key={page.number}>
    <Heading>Chọn cách gửi</Heading>
    <JournalLink icon="inbox" label="Hộp nhóm" detail="Một nơi cho 2–12 người"
      onPress={() => router.push({ pathname: '/journeys/new', params: { kind: 'group' } })} />
    <JournalLink icon="route" label="Chuỗi điểm" detail="Mở lần lượt 2 hoặc 3 chặng" warm
      onPress={() => router.push({ pathname: '/journeys/new', params: { kind: 'trail' } })} />
    <JournalLink icon="qr" label="Mã QR cho quán hoặc CLB" detail="Tối đa 50 người nhận trong 7 ngày"
      onPress={() => router.push({ pathname: '/journeys/new', params: { kind: 'venue' } })} />
    <Heading>Đã tạo</Heading>
    <Caption>Số lượt tính theo tài khoản. Tìm thấy khi ở gần hoặc dùng radar. Hoàn tất khi mở chặng cuối.</Caption>
    <Action label={reload.label} subtle disabled={list.isFetching || profile.isFetching} onPress={() => {
      reload.onPress();
      void profile.refetch();
    }} />
    {(list.isFetching || profile.isFetching) && <Loading />}
    <Problem error={error} />
    {!error && profile.data && items?.map((item) =>
      <JourneyCard key={item.id} item={item} owner={profile.data.id} updatedAt={list.dataUpdatedAt} />)}
    {items?.length === 0 && <Caption>{page.previous ? 'Trang này không còn hành trình nào.' : 'Hành trình đầu tiên của bạn sẽ hiện ở đây.'}</Caption>}
    <PageControls {...page} />
  </Page>;
}
