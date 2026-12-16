import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { currentLocation } from '@/data/location';
import { rememberVenue } from '@/data/venue-codes';
import { inviteUsernameSchema } from '@/domain/invitation';
import { journeyRequestSchema, type JourneyRequest, type JourneyStop } from '@/domain/journey';
import { coordinate, selectUnlockDate } from '@/domain/local-draft';
import { useCapsuleSession } from './auth';
import { Stamp } from './journal';
import { journeyNames } from './journey-card';
import { Action, Caption, Copy, Field, Group, Heading, Loading, Page, Problem, Title } from './ui';

type Kind = JourneyRequest['kind'];
type Review = { owner: string; names: string[]; request: JourneyRequest };
const newStop = () => ({ latitude: '', longitude: '', radius: '100', message: '' });
type StopForm = ReturnType<typeof newStop>;

function prepareStop(stop: StopForm, i: number): JourneyStop {
  const latitude = coordinate(stop.latitude, 90);
  const longitude = coordinate(stop.longitude, 180);
  const radius = Number(stop.radius);
  const message = stop.message.trim();
  const prefix = 'Chặng ' + (i + 1) + ' · ';
  if (!message) throw new Error(prefix + 'Hãy viết lời nhắn.');
  if (latitude === undefined || longitude === undefined) throw new Error(prefix + 'Cần vị trí hợp lệ.');
  if (!/^\d+$/.test(stop.radius.trim()) || radius < 20 || radius > 500) throw new Error(prefix + 'Chọn bán kính 20–500 m.');
  return { center: { latitude, longitude }, radius_m: radius, message };
}

function recipients(kind: Kind, input: string) {
  if (kind === 'venue') return [];
  const names = input.trim().split(/[\s,;]+/).filter(Boolean).map((name) => name.replace(/^@/, '').toLowerCase());
  if (kind === 'trail' && names.length !== 1) throw new Error('Chọn đúng một tài khoản để mở chuỗi điểm.');
  if (kind === 'group' && (names.length < 2 || names.length > 12)) throw new Error('Hãy chọn từ 2 đến 12 tài khoản.');
  if (names.some((name) => !inviteUsernameSchema.safeParse(name).success)) throw new Error('Kiểm tra lại tên tài khoản.');
  if (new Set(names).size !== names.length) throw new Error('Mỗi người nhận chỉ được xuất hiện một lần.');
  return names;
}

export function NewJourney({ kind }: { kind: Kind }) {
  const { api } = useCapsuleSession();
  const client = useQueryClient();
  const [id] = useState(() => Crypto.randomUUID());
  const [code] = useState(() => kind === 'venue' ? Crypto.randomUUID() : undefined);
  const [title, setTitle] = useState('');
  const [handles, setHandles] = useState('');
  const [time, setTime] = useState(() => new Date(Date.now() + 180_000).toISOString());
  const [picker, setPicker] = useState<'date' | 'time'>();
  const [stops, setStops] = useState(() => kind === 'trail' ? [newStop(), newStop()] : [newStop()]);
  const [review, setReview] = useState<Review>();
  const focused = useRef(false);
  useFocusEffect(useCallback(() => {
    focused.current = true;
    return () => { focused.current = false; };
  }, []));
  function patch(index: number, change: Partial<StopForm>) {
    setStops((items) => items.map((item, i) => i === index ? { ...item, ...change } : item));
  }
  const locate = useMutation({
    mutationFn: async (index: number) => ({ index, ...await currentLocation() }),
    onSuccess: ({ index, point }) => patch(index, { latitude: String(point.latitude), longitude: String(point.longitude) }),
  });
  const prepare = useMutation({
    mutationFn: async (): Promise<Review> => {
      if (code === id) throw new Error('Chưa tạo được mã riêng. Hãy quay lại và tạo hành trình mới.');
      if (!title.trim()) throw new Error('Hãy đặt tên cho hành trình.');
      if (kind === 'venue' && Date.parse(time) >= Date.now() + 7 * 86400_000) throw new Error('Chọn giờ mở trong 7 ngày tới.');
      const names = recipients(kind, handles);
      const locations = stops.map(prepareStop);
      const me = await api.me();
      const users = await Promise.all(names.map((name) => name === me.username ? me : api.recipient(name)));
      const parsed = journeyRequestSchema.safeParse({
        id, code, kind, title, unlock_at: time, recipient_ids: users.map((user) => user.id), stops: locations,
      });
      if (!parsed.success) throw new Error('Kiểm tra tên hành trình, người nhận và các chặng.');
      return { owner: me.id, names: users.map((user) => '@' + user.username), request: parsed.data };
    },
    onSuccess: (draft) => setReview(draft),
  });
  const create = useMutation({
    mutationFn: async ({ owner, request }: Review) => {
      // The QR must remain recoverable if the server commits but the response is lost.
      if (request.code) await rememberVenue(owner, request.id, request.code);
      return api.createJourney(request);
    },
    onSuccess: () => {
      for (const key of ['journeys', 'sent', 'inbox', 'nearby']) void client.invalidateQueries({ queryKey: [key] });
      if (focused.current) router.dismissTo('/journeys');
    },
  });
  const busy = locate.isPending || prepare.isPending || !!picker;
  const date = new Date(time);
  if (review) return <Page key="review">
    <Stamp>{journeyNames[kind]}</Stamp>
    <Title>Xem lại trước khi gửi</Title>
    <Group>
      <Heading>{review.request.title}</Heading>
      <Copy>{kind === 'venue' ? 'Bất kỳ ai có mã QR đều có thể nhận hộp. Tối đa 50 người trong 7 ngày.' : 'Riêng tư · ' + review.names.join(', ')}</Copy>
      <Copy>Giờ mở {date.toLocaleString('vi-VN')}</Copy>
      <Caption>Người nhận sẽ thấy ghim của chặng đang mở.</Caption>
    </Group>
    {review.request.stops.map((stop, i) => <Group key={i}>
      <Heading>Chặng {i + 1}</Heading>
      <Copy>{stop.message}</Copy>
      <Caption>{stop.center.latitude.toFixed(5)}, {stop.center.longitude.toFixed(5)} · {stop.radius_m} m</Caption>
    </Group>)}
    <Action label={create.isError ? 'Gửi lại cùng hành trình' : 'Xác nhận tạo hành trình'} disabled={create.isPending} onPress={() => create.mutate(review)} />
    <Action label="Sửa tiếp" subtle disabled={create.isPending} onPress={() => { create.reset(); setReview(undefined); }} />
    {create.isPending && <Loading />}
    <Problem error={create.error} />
  </Page>;

  return <Page key="edit">
    <Title>{journeyNames[kind]}</Title>
    <Group>
      <Field accessibilityLabel="Tên hành trình" placeholder="Đặt tên hành trình" value={title} onChangeText={setTitle} maxLength={80} editable={!busy} />
      {kind === 'venue' ? <Copy>Mã có hiệu lực trong 7 ngày. Chia sẻ tại quán hoặc câu lạc bộ để tối đa 50 người nhận hộp.</Copy> : <>
        <Copy>{kind === 'group' ? 'Nhập 2–12 tên tài khoản, cách nhau bằng dấu phẩy.' : 'Mỗi chặng hiện ra khi người nhận đã mở chặng trước. Hãy đặt các vùng mở cách nhau.'}</Copy>
        <Field accessibilityLabel="Tài khoản người nhận" placeholder={kind === 'group' ? 'alice, bob' : 'Tên người nhận'}
          value={handles} onChangeText={setHandles} editable={!busy} autoCapitalize="none" autoCorrect={false} />
        <Caption>Bạn có thể dùng cả tên tài khoản của mình.</Caption>
      </>}
      <Heading>Ngày giờ mở</Heading>
      <Action label={date.toLocaleDateString('vi-VN')} subtle onPress={() => setPicker('date')} disabled={busy} />
      <Action label={date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} subtle onPress={() => setPicker('time')} disabled={busy} />
      {picker && <>
        <DateTimePicker key={picker} mode={picker} value={date} is24Hour presentation={Platform.OS === 'android' ? 'dialog' : 'inline'}
          onValueChange={(_, value) => {
            setTime((current) => selectUnlockDate(current, value, picker));
            if (Platform.OS === 'android') setPicker(undefined);
          }} onDismiss={() => setPicker(undefined)} />
        {Platform.OS === 'ios' && <Action label="Xong" onPress={() => setPicker(undefined)} />}
      </>}
    </Group>
    {stops.map((stop, i) => <Group key={i}>
      <Stamp>Chặng {i + 1} / {stops.length}</Stamp>
      <Field accessibilityLabel={'Lời nhắn chặng ' + (i + 1)} placeholder="Viết lời nhắn" value={stop.message} multiline maxLength={1500}
        onChangeText={(message) => patch(i, { message })} editable={!busy} />
      <Action label="Dùng vị trí hiện tại" subtle disabled={busy} onPress={() => { prepare.reset(); locate.mutate(i); }} />
      {locate.variables === i && <Problem error={locate.error} />}
      <Field accessibilityLabel="Vĩ độ" placeholder="Vĩ độ" value={stop.latitude} editable={!busy}
        keyboardType="numbers-and-punctuation" onChangeText={(latitude) => patch(i, { latitude })} />
      <Field accessibilityLabel="Kinh độ" placeholder="Kinh độ" value={stop.longitude} editable={!busy}
        keyboardType="numbers-and-punctuation" onChangeText={(longitude) => patch(i, { longitude })} />
      <Caption>Bán kính mở từ 20 đến 500 mét</Caption>
      <Field accessibilityLabel="Bán kính mở" value={stop.radius} onChangeText={(radius) => patch(i, { radius })} keyboardType="number-pad" editable={!busy} />
    </Group>)}
    {kind === 'trail' && <Action label={stops.length === 2 ? 'Thêm chặng thứ ba' : 'Bỏ chặng thứ ba'} subtle disabled={busy}
      onPress={() => setStops(stops.length === 2 ? [...stops, newStop()] : stops.slice(0, 2))} />}
    <Action label="Xem lại hành trình" disabled={busy} onPress={() => { locate.reset(); prepare.mutate(); }} />
    {(prepare.isPending || locate.isPending) && <Loading />}
    <Problem error={prepare.error} />
  </Page>;
}
