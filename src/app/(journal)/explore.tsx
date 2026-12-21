import { useMutation, useQuery } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, View } from 'react-native';

import { currentLocation, LocationPermissionError, refreshLocation } from '@/data/location';
import { alertsEnabled, monitor, setAlerts } from '@/data/nearby-alerts';
import type { Point } from '@/domain/capsule';
import { useCapsuleSession } from '@/presentation/auth';
import { CapsuleMap } from '@/presentation/capsule-map';
import { ExpandableList } from '@/presentation/community';
import { Icon } from '@/presentation/journal';
import { PinDiagram } from '@/presentation/pin-diagram';
import { Action, Caption, Copy, Group, Heading, Loading, Page, Problem, Title } from '@/presentation/ui';

export default function Explore() {
  const { api } = useCapsuleSession();
  // AuthGate unmounts Explore on logout. Late GPS callbacks stay with the old screen.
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
    <Title>Quanh đây</Title>
    {!point && <PinDiagram cards={[]} />}
    <Caption>Khám phá các hộp trong vòng 2 km. Bạn chọn khi nào chia sẻ vị trí.</Caption>
    {profile.isPending && <Loading />}
    <Problem error={profile.error} />
    {profile.isError && <Action label="Tải lại hồ sơ" subtle disabled={profile.isFetching} onPress={() => void profile.refetch()} />}
    <Action label={point ? 'Cập nhật vị trí' : 'Tìm hộp gần tôi'} onPress={() => location.mutate()} disabled={!profile.data || location.isPending} />
    <Problem error={location.error ?? nearby.error} />
    {location.error instanceof LocationPermissionError && <>
      <Action label="Mở cài đặt vị trí" subtle onPress={() => void Linking.openSettings()} />
      <Action label="Xem Hộp thư" subtle onPress={() => router.navigate('/inbox')} />
    </>}
    {(location.isPending || nearby.isLoading) && <Loading />}
    {point && nearby.data && <>
      <CapsuleMap center={point} cards={nearby.data} open={open} />
      {nearby.data.length === 0 && <Copy>Chưa tìm thấy hộp trong 2 km quanh bạn.</Copy>}
      {nearby.data.length > 0 && <Heading>Gần bạn · {nearby.data.length} hộp</Heading>}
      <ExpandableList items={nearby.data} render={card => <Group key={card.id}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon name={card.discovery_mode === 'radar' ? 'compass' : 'pin'} />
          <View style={{ flex: 1 }}><Heading>{card.title}</Heading></View>
        </View>
        <Copy>Cách {card.distance_m} m · Bán kính mở {card.radius_m} m</Copy>
        <Caption>Giờ mở {new Date(card.unlock_at).toLocaleString('vi-VN')}</Caption>
        <Action label={card.discovery_mode === 'radar' ? 'Dò bằng radar' : 'Xem hộp'} subtle onPress={() => open(card.id)} />
      </Group>} />
    </>}
    <Heading>Thông báo khi đến gần</Heading>
    <Action label={alerts ? 'Tắt báo hộp gần đây' : 'Bật báo hộp gần đây'} subtle onPress={() => alertsMutation.mutate(!alerts)} disabled={alertsMutation.isPending || (!alerts && !profile.data)} />
    <Problem error={alertsMutation.error ?? monitorError} />
    <Problem error={refreshError} />
  </Page>;
}
