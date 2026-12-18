import { useMutation, useQuery } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';

import { currentLocation, refreshLocation } from '@/data/location';
import { alertsEnabled, monitor, setAlerts } from '@/data/nearby-alerts';
import type { Point } from '@/domain/capsule';
import { useCapsuleSession } from '@/presentation/auth';
import { CapsuleMap } from '@/presentation/capsule-map';
import { Cover, Icon, JournalLink, Spread } from '@/presentation/journal';
import { NoticeLink } from '@/presentation/notice';
import { Action, Caption, Copy, Group, Heading, Loading, Page, Problem, Title, palette } from '@/presentation/ui';

export default function Home() {
  const { api, signOut } = useCapsuleSession();
  // AuthGate unmounts Home on logout. Late GPS callbacks stay with the old screen.
  const [point, setPoint] = useState<Point | null>(null);
  const [alerts, setAlertState] = useState(alertsEnabled);
  const [refreshError, setRefreshError] = useState<unknown>(null);
  const [monitorError, setMonitorError] = useState<unknown>(null);
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  const profile = useQuery({ queryKey: ['profile'], queryFn: api.me });
  const nearby = useQuery({
    queryKey: ['nearby', point], queryFn: () => api.nearby(point!),
    enabled: !!profile.data && !!point && (focused || alerts),
    refetchInterval: 10_000,
  });
  const location = useMutation({
    mutationFn: currentLocation,
    onSuccess: ({ point: current }) => { setPoint(current); setRefreshError(null); },
  });
  const alertsMutation = useMutation({
    mutationFn: setAlerts,
    onSuccess: (_, enabled) => { setAlertState(enabled); setMonitorError(null); setRefreshError(null); },
  });
  const logout = useMutation({ mutationFn: signOut });

  useEffect(() => {
    if (!alerts || !nearby.data) return;
    let active = true;
    void monitor(nearby.data).then(() => {
      if (active) setMonitorError(null);
    }).catch(error => {
      if (active) setMonitorError(error);
    });
    return () => { active = false; };
  }, [alerts, nearby.data]);

  useEffect(() => {
    if (!point || !alerts) return;
    let active = true;
    let refreshing = false;
    const subscription = AppState.addEventListener('change', (status) => {
      if (status !== 'active' || refreshing || !alertsEnabled()) return;
      refreshing = true;
      void refreshLocation().then(({ point: current }) => {
        if (active && alertsEnabled()) {
          setPoint(current);
          setRefreshError(null);
        }
      }).catch(error => {
        if (active) setRefreshError(error);
      }).finally(() => { refreshing = false; });
    });
    return () => { active = false; subscription.remove(); };
  }, [point, alerts]);

  const open = (id: string) => router.push({ pathname: '/capsule/[id]', params: { id } });

  return <Page cover>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Title>Hộp thời gian</Title>
        {profile.data && <Caption>@{profile.data.username}</Caption>}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Hồ sơ và cài đặt" onPress={() => router.push('/profile')}
        style={{ backgroundColor: palette.mint, borderRadius: 24, padding: 13 }}><Icon name="user" /></Pressable>
    </View>
    <Cover label="Sổ hành trình" title="Gửi một kỷ niệm">
      <Action label="Chôn hộp mới" warm onPress={() => router.push('/create')} disabled={!profile.data} />
    </Cover>
    <Problem error={profile.error} />
    {profile.isError && <Action label="Tải lại hồ sơ" subtle onPress={() => void profile.refetch()} />}
    <Spread>
      <JournalLink tile icon="inbox" label="Hộp đến" onPress={() => router.push('/inbox')} />
      <JournalLink tile icon="qr" label="Nhận lời mời" warm onPress={() => router.push('/invite')} />
    </Spread>
    <JournalLink icon="route" label="Hành trình của tôi" detail="Hộp nhóm, chuỗi điểm và mã QR" onPress={() => router.push('/journeys')} />
    <JournalLink icon="date" warm label="Hẹn mở ở hai nơi" detail="Hai người, hai điểm, một giờ hẹn" onPress={() => router.push('/meetups')} />
    <JournalLink icon="book" label="Hộ chiếu Ký ức" detail="Hộp đã mở và kỷ niệm đôi" onPress={() => router.push('/passport')} />
    <Spread>
      <JournalLink tile icon="sent" label="Hộp đã gửi" onPress={() => router.push('/sent-invitations')} />
      <JournalLink tile icon="drafts" label="Bản nháp" onPress={() => router.push('/drafts')} />
    </Spread>
    <Spread>
      <NoticeLink focused={focused && !!profile.data} />
      <JournalLink tile icon="user" label="Bạn bè" onPress={() => router.push('/friends')} />
    </Spread>
    <Heading>Tìm quanh đây</Heading>
    <Caption>Khám phá các hộp trong vòng 2 km. Bạn chọn khi nào chia sẻ vị trí.</Caption>
    <Action label={point ? 'Cập nhật vị trí' : 'Tìm hộp gần tôi'} onPress={() => location.mutate()} disabled={location.isPending} />
    <Problem error={location.error ?? nearby.error} />
    {(location.isPending || nearby.isFetching) && <Loading />}
    {point && nearby.data && <>
      <CapsuleMap center={point} cards={nearby.data} open={open} />
      {nearby.data.length === 0 && <Copy>Chưa tìm thấy hộp trong 2 km quanh bạn.</Copy>}
      {nearby.data.map((card) => <Group key={card.id}>
        <Copy>{card.title} · {card.distance_m} m</Copy>
        <Copy>Giờ mở {new Date(card.unlock_at).toLocaleString('vi-VN')}</Copy>
        <Action label={card.discovery_mode === 'radar' ? 'Dò bằng radar' : 'Xem hộp'} subtle onPress={() => open(card.id)} />
      </Group>)}
    </>}
    <Action label={alerts ? 'Tắt báo hộp gần đây' : 'Bật báo hộp gần đây'} subtle onPress={() => alertsMutation.mutate(!alerts)} disabled={alertsMutation.isPending} />
    <Problem error={alertsMutation.error ?? monitorError} />
    <Problem error={refreshError} />
    <JournalLink icon="user" label="Hồ sơ và cài đặt" onPress={() => router.push('/profile')} />
    <Action label="Đăng xuất" subtle disabled={logout.isPending} onPress={() => logout.mutate()} />
  </Page>;
}
