import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { router, useRootNavigationState } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { restoreNotificationDevice, setNotificationViewer } from '@/data/push';
import { notificationTargetSchema } from '@/domain/notifications';
import { useCapsuleSession } from './auth';

export function NotificationRoutes() {
  const { api } = useCapsuleSession();
  const client = useQueryClient();
  const profile = useQuery({ queryKey: ['profile'], queryFn: api.me });
  const owner = profile.data?.id;
  const ready = Boolean(useRootNavigationState()?.key);
  const response = Notifications.useLastNotificationResponse();
  const handled = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!owner) return;
    setNotificationViewer(owner);
    const sync = () => { void restoreNotificationDevice(api, owner).catch(() => undefined); };
    sync();
    const focus = AppState.addEventListener('change', (state) => { if (state === 'active') sync(); });
    const incoming = Notifications.addNotificationReceivedListener((notification) => {
      const target = notificationTargetSchema.safeParse(notification.request.content.data);
      if (target.success && target.data.recipient_id === owner) {
        void client.invalidateQueries({ queryKey: ['inbox'] });
        void client.invalidateQueries({ queryKey: ['opening', target.data.capsule_id] });
      }
    });
    return () => {
      setNotificationViewer();
      focus.remove();
      incoming.remove();
    };
  }, [api, client, owner]);

  useEffect(() => {
    if (!ready || !owner || !response) return;
    const { request } = response.notification;
    if (handled.current === request.identifier) return;
    const target = notificationTargetSchema.safeParse(request.content.data);
    if (!target.success) return;
    handled.current = request.identifier;
    Notifications.clearLastNotificationResponse();
    if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER || target.data.recipient_id !== owner) return;
    const id = target.data.capsule_id;
    void client.invalidateQueries({ queryKey: ['inbox'] });
    void client.invalidateQueries({ queryKey: ['opening', id] });
    router.push({ pathname: '/capsule/[id]', params: { id } });
  }, [client, owner, ready, response]);

  return null;
}
