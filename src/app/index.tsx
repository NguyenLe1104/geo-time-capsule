import { useMutation, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Text } from 'react-native';

import { currentLocation } from '@/data/location';
import { alertsEnabled, monitor, setAlerts } from '@/data/nearby-alerts';
import { useCapsuleSession } from '@/presentation/auth';
import { CapsuleMap } from '@/presentation/capsule-map';
import { useDiscovery } from '@/presentation/discovery-state';
import { Action, Copy, Group, Loading, Page, Problem, Title } from '@/presentation/ui';

export default function Home() {
  const { api, signOut } = useCapsuleSession();
  const { point, setPoint } = useDiscovery();
  const [alerts, setAlertState] = useState(alertsEnabled);
  const [monitorError, setMonitorError] = useState<unknown>(null);
  const profile = useQuery({ queryKey: ['profile'], queryFn: api.me });
  const nearby = useQuery({ queryKey: ['nearby', point], queryFn: () => api.nearby(point!), enabled: !!profile.data && !!point, refetchInterval: 10_000 });
  const location = useMutation({
    mutationFn: currentLocation,
    onSuccess: ({ point: current }) => setPoint(current),
  });
  const alertsMutation = useMutation({
    mutationFn: setAlerts,
    onSuccess: (_, enabled) => { setAlertState(enabled); setMonitorError(null); },
  });
  const logout = useMutation({
    mutationFn: async () => {
      await signOut();
      setPoint(null);
    },
  });

  useEffect(() => {
    if (alerts && nearby.data) void monitor(nearby.data).catch(setMonitorError);
  }, [alerts, nearby.data]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active' && point && alertsEnabled()) {
        void currentLocation().then(({ point }) => setPoint(point)).catch(setMonitorError);
      }
    });
    return () => subscription.remove();
  }, [point, setPoint]);

  const open = (id: string) => router.push({ pathname: '/capsule/[id]', params: { id } });

  return <Page>
    <Title>Tìm quanh đây</Title>
    {profile.data && <Text className="text-base font-semibold text-emerald-900">@{profile.data.username}</Text>}
    <Action label="Chôn hộp mới" onPress={() => router.push('/create')} disabled={!profile.data} />
    <Action label="Hộp đến" onPress={() => router.push('/inbox')} subtle />
    <Action label="Hẹn mở ở hai nơi" onPress={() => router.push('/meetups')} subtle />
    <Action label="Nhận lời mời" onPress={() => router.push('/invite')} subtle />
    <Action label="Hộp đã gửi" onPress={() => router.push('/sent-invitations')} subtle />
    <Action label="Bản nháp" onPress={() => router.push('/drafts')} subtle />
    <Action label="Hồ sơ và cài đặt" onPress={() => router.push('/profile')} subtle />
    <Action label="Hộ chiếu Ký ức" onPress={() => router.push('/passport')} subtle />
    <Action label={point ? 'Cập nhật vị trí' : 'Tìm hộp gần tôi'} onPress={() => location.mutate()} disabled={location.isPending} />
    <Problem error={profile.error ?? location.error ?? nearby.error} />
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
    <Action label="Đăng xuất" subtle disabled={logout.isPending} onPress={() => logout.mutate()} />
  </Page>;
}
