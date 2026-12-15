import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { inviteUsernameSchema } from '@/domain/invitation';
import { selectUnlockDate } from '@/domain/local-draft';
import { useCapsuleSession } from './auth';
import { Action, Copy, Field, Group, Loading, Page, Problem } from './ui';

type Boundary = 'starts_at' | 'ends_at';
type Picker = { boundary: Boundary; mode: 'date' | 'time' };

function initialWindow() {
  const start = new Date();
  start.setSeconds(0, 0);
  return { starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 3_600_000).toISOString() };
}

export function NewMeetup() {
  const { api } = useCapsuleSession();
  const query = useQueryClient();
  const [id] = useState(() => Crypto.randomUUID());
  const { partner } = useLocalSearchParams();
  const [username, setUsername] = useState(() => inviteUsernameSchema.safeParse(partner).data ?? '');
  const [times, setTimes] = useState(initialWindow);
  const [picker, setPicker] = useState<Picker>();
  const focused = useRef(false);
  useFocusEffect(useCallback(() => {
    focused.current = true;
    return () => { focused.current = false; };
  }, []));

  const create = useMutation({
    mutationFn: async () => {
      const handle = username.trim().replace(/^@/, '').toLowerCase();
      if (!inviteUsernameSchema.safeParse(handle).success) throw new Error('Nhập tên tài khoản người bạn muốn hẹn.');
      if (Date.parse(times.starts_at) >= Date.parse(times.ends_at)) throw new Error('Giờ kết thúc phải sau giờ bắt đầu.');
      const [me, partner] = await Promise.all([api.me(), api.recipient(handle)]);
      if (me.id === partner.id) throw new Error('Hãy chọn một tài khoản khác để hẹn.');
      return api.createMeetup({ id, partner_id: partner.id, ...times });
    },
    onSuccess: (created) => {
      void query.invalidateQueries({ queryKey: ['meetups'] });
      if (focused.current) router.replace({ pathname: '/meetups/[id]', params: { id: created.id } });
    },
  });

  function timeFields(boundary: Boundary, label: string) {
    const date = new Date(times[boundary]);
    return <Group>
      <Copy>{label}</Copy>
      <Action label={date.toLocaleDateString('vi-VN')} subtle disabled={create.isPending}
        onPress={() => setPicker({ boundary, mode: 'date' })} />
      <Action label={date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} subtle
        disabled={create.isPending} onPress={() => setPicker({ boundary, mode: 'time' })} />
      {picker?.boundary === boundary && <>
        <DateTimePicker key={picker.mode} mode={picker.mode} value={date} is24Hour
          presentation={Platform.OS === 'android' ? 'dialog' : 'inline'}
          onValueChange={(_, value) => {
            setTimes((current) => ({ ...current, [boundary]: selectUnlockDate(current[boundary], value, picker.mode) }));
            if (Platform.OS === 'android') setPicker(undefined);
          }}
          onDismiss={() => setPicker(undefined)} />
        {Platform.OS === 'ios' && <Action label="Xong" subtle onPress={() => setPicker(undefined)} />}
      </>}
    </Group>;
  }

  return <Page>
    <Copy>Hai bạn có thể ghé vào các thời điểm khác nhau trong cùng khung giờ. Khi cả hai đã ghé, mỗi người sẽ đọc được lời nhắn của người kia.</Copy>
    <Field accessibilityLabel="Tên tài khoản người được mời" placeholder="Tên tài khoản người được mời"
      value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} maxLength={65} editable={!create.isPending} />
    {timeFields('starts_at', 'Bắt đầu theo giờ trên máy')}
    {timeFields('ends_at', 'Kết thúc theo giờ trên máy')}
    <Action label="Gửi lời hẹn" disabled={create.isPending || !!picker} onPress={() => create.mutate()} />
    {create.isPending && <Loading />}
    <Problem error={create.error} />
  </Page>;
}
