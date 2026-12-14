import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { router, Stack, usePathname, useRootNavigationState } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/global.css';
import '@/data/nearby-alerts';
import { pendingInvite } from '@/data/invitations';
import { AuthGate } from '@/presentation/auth';
import { NotificationRoutes } from '@/presentation/notification-routes';

export const unstable_settings = { anchor: 'index' };

function OpenPendingInvite() {
  const ready = Boolean(useRootNavigationState()?.key);
  const pathname = usePathname();
  const handled = useRef(false);
  useEffect(() => {
    if (!ready || handled.current) return;
    let active = true;
    void pendingInvite().then((code) => {
      if (!active) return;
      handled.current = true;
      if (code && pathname !== '/invite') router.push({ pathname: '/invite', params: { code } }, { withAnchor: true });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [pathname, ready]);
  return null;
}

function Routes() {
  const [query] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 5_000 } } }));
  return <QueryClientProvider client={query}>
    <Stack screenOptions={{
      headerStyle: { backgroundColor: '#F4F7F1' },
      headerTintColor: '#102F28',
      headerShadowVisible: false,
      contentStyle: { backgroundColor: '#F4F7F1' },
    }}>
      <Stack.Screen name="index" options={{ title: 'Hộp thời gian' }} />
      <Stack.Screen name="create" options={{ title: 'Chôn hộp' }} />
      <Stack.Screen name="drafts" options={{ title: 'Bản nháp' }} />
      <Stack.Screen name="inbox" options={{ title: 'Hộp đến' }} />
      <Stack.Screen name="meetups/index" options={{ title: 'Hẹn mở ở hai nơi' }} />
      <Stack.Screen name="meetups/new" options={{ title: 'Tạo cuộc hẹn' }} />
      <Stack.Screen name="meetups/[id]" options={{ title: 'Cuộc hẹn' }} />
      <Stack.Screen name="invite" options={{ title: 'Nhận lời mời' }} />
      <Stack.Screen name="sent-invitations" options={{ title: 'Hộp đã gửi' }} />
      <Stack.Screen name="profile" options={{ title: 'Hồ sơ và cài đặt' }} />
      <Stack.Screen name="passport" options={{ title: 'Hộ chiếu Ký ức' }} />
      <Stack.Screen name="capsule/[id]" options={{ title: 'Hộp thời gian' }} />
      <Stack.Screen name="polaroid/[id]" options={{ title: 'Thẻ Polaroid' }} />
    </Stack>
    <OpenPendingInvite />
    <NotificationRoutes />
  </QueryClientProvider>;
}

export default function Layout() {
  return <SafeAreaProvider><AuthGate><Routes /></AuthGate></SafeAreaProvider>;
}
