import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking } from 'react-native';

import { APIError } from '@/data/api';
import { currentLocation, LocationPermissionError } from '@/data/location';
import { coordinate } from '@/domain/local-draft';
import type { Meetup, MeetupDetail } from '@/domain/meetup';
import { Anniversary } from './anniversary';
import { AudioLink } from './audio-link';
import { useCapsuleSession } from './auth';
import { Stamp } from './journal';
import { MeetupRecording } from './meetup-recording';
import { Action, Copy, Field, Group, Loading, Page, Problem, Title } from './ui';

export function meetupStatus(meetup: Meetup) {
  switch (meetup.state) {
    case 'pending': return meetup.is_creator ? 'Chờ chấp nhận' : 'Lời hẹn mới';
    case 'sealing': return meetup.sealed ? 'Chờ bạn kia niêm phong' : 'Chọn điểm và niêm phong';
    case 'scheduled': return 'Chưa tới giờ hẹn';
    case 'ready': return 'Đã tới giờ hẹn';
    case 'waiting': return meetup.visited ? 'Chờ bạn kia ghé' : 'Đến lượt bạn ghé';
    case 'opened': return 'Đã mở';
    case 'expired': return 'Đã hết hẹn';
  }
}

export function MeetupSchedule({ meetup }: { meetup: Meetup }) {
  return <Copy>Từ {new Date(meetup.starts_at).toLocaleString('vi-VN')}{'\n'}Đến {new Date(meetup.ends_at).toLocaleString('vi-VN')}</Copy>;
}

function progress(sealed: boolean, visited: boolean) {
  if (visited) return 'Đã ghé';
  return sealed ? 'Đã niêm phong' : 'Chưa niêm phong';
}

function MeetupProblem({ error }: { error: unknown }) {
  if (error instanceof APIError) {
    if (error.code === 'invalid_location') return <Copy>Kiểm tra độ chính xác GPS và bật ngày giờ tự động trên máy rồi thử lại.</Copy>;
    if (error.code === 'outside_radius') return <Copy>Hãy đến gần điểm bạn đã chọn hơn rồi xác nhận lại.</Copy>;
    if (error.code === 'not_found') return <Copy>Bạn không có cuộc hẹn này.</Copy>;
  }
  return <>
    <Problem error={error} />
    {error instanceof LocationPermissionError && <Action label="Mở cài đặt vị trí" subtle onPress={() => void Linking.openSettings()} />}
  </>;
}

function SealNote({ id, refresh }: { id: string; refresh: () => Promise<void> }) {
  const { api } = useCapsuleSession();
  const [message, setMessage] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [radius, setRadius] = useState('100');
  const [recording, setRecording] = useState(false);
  const [audio, setAudio] = useState<string>();
  const locate = useMutation({
    onMutate: (): void => { seal.reset(); },
    mutationFn: currentLocation,
    onSuccess: ({ point }) => {
      setLatitude(String(point.latitude));
      setLongitude(String(point.longitude));
    },
  });
  const seal = useMutation({
    onMutate: (): void => { locate.reset(); },
    mutationFn: async () => {
      const lat = coordinate(latitude, 90);
      const lng = coordinate(longitude, 180);
      if (lat === undefined || lng === undefined) throw new Error('Chọn vị trí hiện tại hoặc nhập tọa độ hợp lệ.');
      const meters = Number(radius);
      if (!/^\d+$/.test(radius.trim()) || meters < 20 || meters > 500) throw new Error('Chọn bán kính từ 20 đến 500 mét.');
      if (!message.trim()) throw new Error('Hãy viết lời nhắn trước khi niêm phong.');
      if (audio) await api.uploadMeetupAudio(id, audio);
      return api.sealMeetup(id, {
        center: { latitude: lat, longitude: lng }, radius_m: meters, message: message.trim(), audio: audio ? true : undefined,
      });
    },
    onSettled: refresh,
  });
  const busy = locate.isPending || seal.isPending || recording;
  return <Group>
    <Copy>Điểm hẹn của bạn</Copy>
    <Copy>Chọn nơi đủ xa để hai vùng không chạm nhau. Nếu mỗi người chọn bán kính 100 m, hai điểm cần cách nhau hơn 200 m.</Copy>
    <Action label="Dùng vị trí hiện tại" subtle disabled={busy} onPress={() => locate.mutate()} />
    <Field accessibilityLabel="Vĩ độ" placeholder="Vĩ độ" keyboardType="numbers-and-punctuation"
      value={latitude} onChangeText={setLatitude} editable={!busy} />
    <Field accessibilityLabel="Kinh độ" placeholder="Kinh độ" keyboardType="numbers-and-punctuation"
      value={longitude} onChangeText={setLongitude} editable={!busy} />
    <Copy>Bán kính xác nhận (mét)</Copy>
    <Field accessibilityLabel="Bán kính" keyboardType="number-pad" value={radius} onChangeText={setRadius} editable={!busy} />
    <Field accessibilityLabel="Lời nhắn" placeholder="Viết lời nhắn cho người kia" multiline maxLength={4000}
      value={message} onChangeText={setMessage} editable={!busy} />
    <MeetupRecording uri={audio} change={setAudio} busy={setRecording} disabled={locate.isPending || seal.isPending} />
    <Action label="Niêm phong lời nhắn" disabled={busy} onPress={() => {
      Alert.alert('Niêm phong lời nhắn?', 'Điểm hẹn, bán kính và lời nhắn sẽ được cố định. Người kia chỉ thấy tiến độ của bạn đến khi cả hai đã ghé.', [
        { text: 'Sửa tiếp', style: 'cancel' },
        { text: 'Niêm phong', onPress: () => seal.mutate() },
      ]);
    }} />
    {busy && <Loading />}
    <MeetupProblem error={seal.error ?? locate.error} />
  </Group>;
}

function MeetupProgress({ meetup, refresh }: { meetup: MeetupDetail; refresh: () => Promise<void> }) {
  const { api } = useCapsuleSession();
  const accept = useMutation({ mutationFn: () => api.acceptMeetup(meetup.id), onSettled: refresh });
  const visit = useMutation({
    mutationFn: async () => {
      const sample = await currentLocation();
      if (sample.accuracy_m === null) throw new Error('GPS chưa báo độ chính xác. Hãy thử lại ngoài trời.');
      return api.visitMeetup(meetup.id, {
        ...sample.point, accuracy_m: sample.accuracy_m, observed_at: sample.observed_at,
      });
    },
    onSettled: refresh,
  });

  if (meetup.state === 'expired') return <Copy>Cuộc hẹn kết thúc trước khi cả hai ghé đủ. Lời nhắn vẫn được giữ kín.</Copy>;
  if (meetup.state === 'opened') return <>
    <Group>
      <Copy>Lời nhắn từ @{meetup.partner_username}</Copy>
      <Copy>{meetup.message}</Copy>
      {meetup.audio_url && <AudioLink refresh={async () => {
        const url = (await api.meetup(meetup.id)).audio_url;
        if (!url) throw new Error('Không tìm thấy bản ghi âm.');
        return url;
      }} />}
    </Group>
    {meetup.my_message && <Group>
      <Copy>Lời nhắn của bạn</Copy>
      <Copy>{meetup.my_message}</Copy>
      {meetup.my_audio_url && <AudioLink refresh={async () => {
        const url = (await api.meetup(meetup.id)).my_audio_url;
        if (!url) throw new Error('Không tìm thấy bản ghi âm.');
        return url;
      }} />}
    </Group>}
    {meetup.opened_at && <Anniversary kind="meetup" id={meetup.id} openedAt={meetup.opened_at} />}
    <Action label="Hẹn lại" onPress={() => router.push({ pathname: '/meetups/new', params: { partner: meetup.partner_username } })} />
  </>;
  if (meetup.state === 'pending') return meetup.is_creator
    ? <Copy>Chờ @{meetup.partner_username} chấp nhận trước khi chọn điểm và viết lời nhắn.</Copy>
    : <Group>
      <Copy>Hai bạn tự chọn điểm riêng. Khi cả hai ghé đúng chỗ trong khung giờ, mỗi người sẽ đọc được lời nhắn của người kia.</Copy>
      <Action label="Chấp nhận lời hẹn" disabled={accept.isPending} onPress={() => accept.mutate()} />
      {accept.isPending && <Loading />}
      <MeetupProblem error={accept.error} />
    </Group>;

  return <>
    <Group>
      <Stamp>Bạn · {progress(meetup.sealed, meetup.visited)}</Stamp>
      <Stamp>@{meetup.partner_username} · {progress(meetup.partner_sealed, meetup.partner_visited)}</Stamp>
      {meetup.center && !meetup.visited && <Copy>Điểm của bạn · {meetup.center.latitude.toFixed(5)}, {meetup.center.longitude.toFixed(5)} · {meetup.radius_m} m</Copy>}
    </Group>
    {!meetup.sealed && <SealNote id={meetup.id} refresh={refresh} />}
    {(meetup.state === 'ready' || meetup.state === 'waiting') && !meetup.visited && <>
      <Action label="Xác nhận đã ghé" disabled={visit.isPending} onPress={() => visit.mutate()} />
      {visit.isPending && <Loading />}
      <MeetupProblem error={visit.error} />
    </>}
  </>;
}

export function useMeetupFocus() {
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  return focused;
}

export function MeetupScreen({ id }: { id: string }) {
  const { api } = useCapsuleSession();
  const query = useQueryClient();
  const focused = useMeetupFocus();
  const detail = useQuery({
    queryKey: ['meetups', id], queryFn: () => api.meetup(id), refetchOnMount: 'always',
    refetchInterval: ({ state }) => {
      const item = state.data;
      if (!focused || !item || item.state === 'opened' || item.state === 'expired') return false;
      return 10_000;
    },
  });
  const refresh = async () => {
    await query.invalidateQueries({ queryKey: ['meetups'] });
    await query.invalidateQueries({ queryKey: ['passport', 'meetups'] });
  };
  const item = detail.data;
  const denied = detail.error instanceof APIError && ['not_found', 'unauthorized', 'account_deleted'].includes(detail.error.code);
  return <Page>
    {item && !denied && <>
      <Title>{meetupStatus(item)}</Title>
      <Copy>Hẹn với @{item.partner_username}</Copy>
      <MeetupSchedule meetup={item} />
      <MeetupProgress meetup={item} refresh={refresh} />
    </>}
    {detail.isFetching && !item && <Loading />}
    <MeetupProblem error={detail.error} />
    <Action label={detail.isError ? 'Thử lại' : 'Cập nhật tiến độ'} subtle disabled={detail.isFetching} onPress={() => void refresh()} />
  </Page>;
}
