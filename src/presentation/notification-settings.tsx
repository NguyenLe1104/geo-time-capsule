import { useMutation } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState, Linking } from 'react-native';

import { notificationOptions, NotificationPermissionError, restoreNotificationDevice, saveNotificationOptions } from '@/data/push';
import type { NotificationOptions } from '@/domain/notifications';
import { useCapsuleSession } from './auth';
import { Action, Copy, Group, Loading, Problem } from './ui';

export function NotificationSettings({ owner }: { owner: string }) {
  const { api } = useCapsuleSession();
  const [options, setOptions] = useState(() => notificationOptions(owner));
  const change = useMutation({
    mutationFn: (next: NotificationOptions) => saveNotificationOptions(api, owner, next),
    onSuccess: (_, next) => setOptions(next),
  });
  const permissionDenied = change.error instanceof NotificationPermissionError;
  const reset = change.reset;
  useFocusEffect(useCallback(() => {
    let active = true;
    const sync = () => {
      void restoreNotificationDevice(api, owner).then((granted) => {
        if (!active) return;
        setOptions(notificationOptions(owner));
        if (granted && permissionDenied) reset();
      }).catch(() => undefined);
    };
    sync();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    return () => { active = false; subscription.remove(); };
  }, [api, owner, permissionDenied, reset]));

  return <Group>
    <Copy>Thông báo hộp thời gian</Copy>
    <Action label={options.new_capsules ? 'Tắt báo hộp mới' : 'Bật báo hộp mới'} subtle disabled={change.isPending}
      onPress={() => change.mutate({ ...options, new_capsules: !options.new_capsules })} />
    <Action label={options.due_capsules ? 'Tắt báo đến giờ mở' : 'Bật báo đến giờ mở'} subtle disabled={change.isPending}
      onPress={() => change.mutate({ ...options, due_capsules: !options.due_capsules })} />
    {change.isPending && <Loading />}
    {permissionDenied &&
      <Action label="Mở cài đặt thông báo" subtle onPress={() => void Linking.openSettings()} />}
    <Problem error={change.error} />
  </Group>;
}
