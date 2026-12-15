import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Image } from 'expo-image';
import * as Location from 'expo-location';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Text } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { APIError } from '@/data/api';
import { currentLocation, LocationPermissionError } from '@/data/location';
import type { InboxItem, Point } from '@/domain/capsule';
import { useCapsuleSession } from '@/presentation/auth';
import { CapsuleSafety } from '@/presentation/capsule-safety';
import { Action, Copy, Group, Loading, Page, Problem, Title } from '@/presentation/ui';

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
    <Animated.Text accessible={false} style={[{ alignSelf: 'center', fontSize: 70, color: '#126452' }, style]}>↑</Animated.Text>
    <Copy>{distance} m · {bearing}°{heading === undefined ? ' so với hướng Bắc' : ''}</Copy>
  </Group>;
}

function AudioLink({ refresh }: { refresh: () => Promise<string> }) {
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const [loadedAt, setLoadedAt] = useState<number>();
  const play = useMutation({
    mutationFn: async () => {
      if (status.playing) { player.pause(); return; }
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (!loadedAt || status.didJustFinish || Date.now() - loadedAt >= 45_000) {
        player.replace(await refresh());
        setLoadedAt(Date.now());
      }
      player.play();
    },
    onError: () => setLoadedAt(undefined),
  });
  return <>
    <Action label={status.playing ? 'Tạm dừng' : 'Nghe lời nhắn'} onPress={() => play.mutate()} disabled={play.isPending} />
    <Problem error={play.error} />
  </>;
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
      <Title>{content.data.title}</Title>
      {content.data.message && <Copy>{content.data.message}</Copy>}
      {content.data.photo_url && <Image
        key={content.dataUpdatedAt}
        accessibilityLabel="Ảnh kỷ niệm"
        source={content.data.photo_url}
        cachePolicy="none"
        contentFit="contain"
        onError={() => setFailedPhoto(content.dataUpdatedAt)}
        style={{ width: '100%', height: 300, borderRadius: 14 }}
      />}
      {failedPhoto === content.dataUpdatedAt && <Copy>Ảnh chưa tải được. Hãy tải lại tệp.</Copy>}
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
      <Action label="Tạo thẻ Polaroid" subtle onPress={() => router.push({ pathname: '/polaroid/[id]', params: { id } })} />
      <Problem error={content.error} />
    </> : opened ? <>
      <Title>{opening.data.title}</Title>
      {content.isFetching && <Loading />}
      {content.isError && <Action label="Tải lại kỷ niệm" onPress={() => void refetchContent()} />}
      <Problem error={content.error} />
    </> : <>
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
    <Text accessibilityLiveRegion="polite">{content.data ? 'Hộp đã mở' : ''}</Text>
    {opening.data && <CapsuleSafety id={id} sender={content.data?.sender_username} />}
  </Page>;
}
