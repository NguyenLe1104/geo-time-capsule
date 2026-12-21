import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { APIError } from '@/data/api';
import { currentLocation, LocationPermissionError } from '@/data/location';
import type { InboxItem, Point } from '@/domain/capsule';
import { Anniversary } from '@/presentation/anniversary';
import { AudioLink } from '@/presentation/audio-link';
import { useCapsuleSession } from '@/presentation/auth';
import { CapsuleSafety } from '@/presentation/capsule-safety';
import { RecipientFeedback } from '@/presentation/feedback';
import { Envelope, Icon } from '@/presentation/journal';
import { MemoryHeader } from '@/presentation/memory-header';
import { Action, Caption, Copy, Group, Loading, Page, Problem, Title, palette } from '@/presentation/ui';

function Radar({ bearing, distance }: { bearing: number; distance: number }) {
  const [heading, setHeading] = useState<number>();
  const angle = useSharedValue(0);
  useEffect(() => {
    let subscription: Location.LocationSubscription | undefined;
    let disposed = false;
    void Location.watchHeadingAsync(({ trueHeading, magHeading }) => setHeading(trueHeading >= 0 ? trueHeading : magHeading))
      .then((watch) => { if (disposed) watch.remove(); else subscription = watch; })
      .catch(() => undefined);
    return () => { disposed = true; subscription?.remove(); };
  }, []);
  useEffect(() => {
    const next = bearing - (heading ?? 0);
    const rotation = ((next - angle.get() + 540) % 360 + 360) % 360 - 180;
    angle.set(withTiming(angle.get() + rotation, { duration: 160 }));
  }, [angle, bearing, heading]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: angle.get() + 'deg' }] }));
  return <Group>
    <View style={{ alignSelf: 'center', borderRadius: 92, padding: 36, backgroundColor: palette.soft }}>
      <Animated.View accessible={false} style={[{ padding: 12 }, style]}>
        <View style={{ transform: [{ rotate: '-45deg' }, { scale: 2 }] }}><Icon name="compass" /></View>
      </Animated.View>
    </View>
    <Copy>{distance} m · {bearing}°{heading === undefined ? ' so với hướng Bắc' : ''}</Copy>
  </Group>;
}


export function CapsuleDetail({ id }: { id: string }) {
  const { api } = useCapsuleSession();
  const query = useQueryClient();
  const openingKey = ['opening', id];
  const opening = useQuery({
    queryKey: openingKey,
    queryFn: () => api.opening(id),
    refetchOnMount: 'always',
    refetchInterval: ({ state }) => state.data?.status === 'not_due' ? 15_000 : false,
  });
  const opened = opening.data?.status === 'opened';
  const [tracking, setTracking] = useState(false);
  const [trackingError, setTrackingError] = useState<unknown>(null);
  const radar = useMutation({
    onMutate: (): void => {
      if (unlock.isError) unlock.reset();
      setTrackingError(null);
    },
    mutationFn: (point: Point) => api.radar(id, point),
  });
  const refreshRadar = radar.mutate;
  useFocusEffect(useCallback(() => {
    if (!tracking || opened) return;
    let disposed = false;
    let subscription: Location.LocationSubscription | undefined;
    let last = 0;
    const begin = async () => {
      const { point } = await currentLocation();
      if (disposed) return;
      refreshRadar(point);
      last = Date.now();
      subscription = await Location.watchPositionAsync({
        accuracy: Location.Accuracy.High, distanceInterval: 5, timeInterval: 3_000,
      }, ({ coords }) => {
        if (!disposed && Date.now() - last >= 3_000) {
          last = Date.now();
          refreshRadar({ latitude: coords.latitude, longitude: coords.longitude });
        }
      });
      if (disposed) subscription.remove();
    };
    void begin().catch((error) => { if (!disposed) setTrackingError(error); });
    return () => { disposed = true; subscription?.remove(); };
  }, [tracking, opened, refreshRadar]));
  const unlock = useMutation({
    onMutate: (): void => {
      if (radar.isError) radar.reset();
      setTrackingError(null);
    },
    mutationFn: async () => {
      const location = await currentLocation();
      if (location.accuracy_m === null) throw new Error('GPS chưa báo độ chính xác. Hãy thử lại ngoài trời.');
      return api.unlock(id, { ...location.point, accuracy_m: location.accuracy_m, observed_at: location.observed_at });
    },
    onSuccess: () => {
      query.setQueryData<InboxItem>(openingKey, (item) => item && { ...item, status: 'opened' });
      void query.invalidateQueries({ queryKey: ['passport'] });
      void query.invalidateQueries({ queryKey: ['inbox'] });
    },
    onError: (error) => {
      if (error instanceof APIError && error.code === 'too_early') void opening.refetch();
    },
  });
  const content = useQuery({
    queryKey: ['content', id], queryFn: () => api.content(id), enabled: opened, refetchOnMount: 'always',
  });
  const refetchContent = content.refetch;
  useFocusEffect(useCallback(() => {
    const updated = query.getQueryState(['content', id])?.dataUpdatedAt;
    if (opened && updated && Date.now() - updated >= 40_000) void refetchContent();
  }, [id, opened, query, refetchContent]));
  const [failedPhoto, setFailedPhoto] = useState(0);
  const error = trackingError ?? unlock.error ?? radar.error;
  const opensAt = opening.data && new Date(opening.data.unlock_at).toLocaleString('vi-VN');

  const denied = [opening.error, content.error].find((failure) => failure instanceof APIError &&
    ['not_found', 'locked', 'unauthorized', 'account_deleted'].includes(failure.code));
  if (denied) return <Page>
    <Title>Mở hộp</Title>
    <Problem error={denied} />
    <Action label="Về trang chính" onPress={() => router.dismissTo('/')} />
  </Page>;

  return <Page>
    {!opening.data ? <>
      <Title>Mở hộp</Title>
      {opening.isFetching && <Loading />}
      <Problem error={opening.error} />
      {opening.isError && <Action label="Thử lại" onPress={() => void opening.refetch()} />}
    </> : opened && content.data ? <>
      <MemoryHeader content={content.data} updatedAt={content.dataUpdatedAt} onError={() => setFailedPhoto(content.dataUpdatedAt)} />
      {content.data.message && <Copy>{content.data.message}</Copy>}
      {content.data.photo_url && failedPhoto === content.dataUpdatedAt && <Copy>Ảnh chưa tải được. Hãy tải lại tệp.</Copy>}
      {content.data.audio_url && <AudioLink key={content.dataUpdatedAt} refresh={async () => {
        // Refetching the parent query here would remount the player during playback.
        const result = await api.content(id);
        if (!result.audio_url) throw new Error('Audio không còn trong hộp này.');
        return result.audio_url;
      }} />}
      {(content.data.photo_url || content.data.audio_url) &&
        <Action label="Tải lại tệp" subtle disabled={content.isFetching} onPress={() => void refetchContent()} />}
      {content.data.sender_username && <Action label="Gửi hộp đáp lại" onPress={() => {
        const sender = content.data?.sender_username;
        if (sender) router.push({ pathname: '/create', params: { replyTo: sender } });
      }} />}
      {content.data.sender_username && <RecipientFeedback id={id} sender={content.data.sender_username} />}
      <Action label="Tạo thẻ Polaroid" subtle onPress={() => router.push({ pathname: '/polaroid/[id]', params: { id } })} />
      {content.data.sender_username && <Action label="Hẹn mở ở hai nơi" subtle onPress={() => {
        const partner = content.data?.sender_username;
        if (partner) router.push({ pathname: '/meetups/new', params: { partner } });
      }} />}
      {content.data.unlocked_at && <Anniversary kind="capsule" id={id} openedAt={content.data.unlocked_at} />}
      <Action label="Vào Hộp đến" subtle onPress={() => router.dismissTo('/inbox')} />
      <Problem error={content.error} />
    </> : opened ? <>
      <Title>{opening.data.title}</Title>
      {content.isFetching && <Loading />}
      {content.isError && <Action label="Tải lại kỷ niệm" onPress={() => void refetchContent()} />}
      <Problem error={content.error} />
    </> : <>
      <Envelope waiting={opening.data.status === 'not_due'} />
      <Title>{opening.data.title}</Title>
      <Copy>Giờ mở {opensAt}</Copy>
      {opening.data.status === 'not_due' ? <>
        <Copy>Chưa đến giờ mở. Quay lại vào giờ hẹn hoặc kiểm tra lại giờ máy chủ.</Copy>
        <Action label="Kiểm tra giờ mở" subtle disabled={opening.isFetching} onPress={() => void opening.refetch()} />
      </> :
        <Copy>Đã đến giờ. Đứng gần điểm chôn và dùng vị trí chính xác để mở hộp.</Copy>}
      <Action label={tracking ? 'Dừng radar' : 'Bật radar'} subtle onPress={() => {
        if (unlock.isError) unlock.reset();
        radar.reset();
        setTrackingError(null);
        setTracking(!tracking);
      }} />
      {radar.data && <Radar bearing={radar.data.bearing} distance={radar.data.distance_m} />}
      {opening.data.status === 'due' &&
        <Action label="Xác nhận vị trí và mở" onPress={() => unlock.mutate()} disabled={unlock.isPending} />}
      {error instanceof LocationPermissionError &&
        <Action label="Mở cài đặt vị trí" subtle onPress={() => void Linking.openSettings()} />}
      {unlock.isPending && <Loading />}
      <Problem error={error ?? opening.error} />
    </>}
    {opened && content.data && <Caption announce>Hộp đã mở</Caption>}
    {opening.data && <CapsuleSafety id={id} sender={content.data?.sender_username} />}
  </Page>;
}
