import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Image } from 'expo-image';
import * as Location from 'expo-location';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Text } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { currentLocation } from '@/data/location';
import type { Point } from '@/domain/capsule';
import { useCapsuleSession } from '@/presentation/auth';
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

function AudioLink({ url, refresh }: { url: string; refresh: () => Promise<string | undefined> }) {
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const [loaded, setLoaded] = useState(false);
  const play = useMutation({
    mutationFn: async () => {
      if (status.playing) { player.pause(); return; }
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (!loaded || status.didJustFinish) {
        player.replace((await refresh()) ?? url);
        setLoaded(true);
      }
      player.play();
    },
  });
  return <>
    <Action label={status.playing ? 'Tạm dừng' : 'Nghe lời nhắn'} onPress={() => play.mutate()} disabled={play.isPending} />
    <Problem error={play.error} />
  </>;
}

export default function CapsuleDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api } = useCapsuleSession();
  const query = useQueryClient();
  const [opened, setOpened] = useState(false);
  const [tracking, setTracking] = useState(false);
  const [trackingError, setTrackingError] = useState<unknown>(null);
  const radar = useMutation({ mutationFn: (point: Point) => api.radar(id, point) });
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
    mutationFn: async () => {
      const location = await currentLocation();
      if (location.accuracy_m === null) throw new Error('GPS chưa báo độ chính xác. Hãy thử lại ngoài trời.');
      return api.unlock(id, { ...location.point, accuracy_m: location.accuracy_m, observed_at: location.observed_at });
    },
    onSuccess: () => {
      setOpened(true);
      void query.invalidateQueries({ queryKey: ['passport'] });
      void query.invalidateQueries({ queryKey: ['inbox'] });
    },
  });
  const content = useQuery({
    queryKey: ['content', id], queryFn: () => api.content(id), enabled: opened, staleTime: 30_000,
  });
  return <Page>
    {content.data ? <>
      <Title>{content.data.title}</Title>
      {content.data.message && <Copy>{content.data.message}</Copy>}
      {content.data.photo_url && <Image source={content.data.photo_url} contentFit="contain" style={{ width: '100%', height: 300, borderRadius: 14 }} />}
      {content.data.audio_url && <AudioLink url={content.data.audio_url} refresh={async () => (await content.refetch()).data?.audio_url} />}
    </> : <>
      <Title>Mở hộp</Title>
      <Copy>Đến đúng vị trí sau giờ hẹn để xem kỷ niệm.</Copy>
      <Action label={tracking ? 'Dừng radar' : 'Bật radar'} subtle onPress={() => {
        setTrackingError(null);
        setTracking(!tracking);
      }} />
      {radar.data && <Radar bearing={radar.data.bearing} distance={radar.data.distance_m} />}
      <Action label="Xác nhận vị trí và mở" onPress={() => unlock.mutate()} disabled={unlock.isPending || opened} />
      <Action label="Xem hộp đã mở" subtle onPress={() => setOpened(true)} disabled={opened} />
      {content.isError && <Action label="Quay lại kiểm tra vị trí" subtle onPress={() => setOpened(false)} />}
      {(unlock.isPending || content.isFetching) && <Loading />}
      <Problem error={(opened && content.error) || unlock.error || trackingError || radar.error} />
    </>}
    <Text accessibilityLiveRegion="polite">{content.data ? 'Hộp đã mở' : ''}</Text>
  </Page>;
}
