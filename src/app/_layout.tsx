import { useFonts } from 'expo-font';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { router, Stack, usePathname, useRootNavigationState, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/global.css';
import '@/data/nearby-alerts';
import { pendingInvite } from '@/data/invitations';
import { AuthGate, useCapsuleSession } from '@/presentation/auth';
import { NotificationRoutes } from '@/presentation/notification-routes';
import { OutboxSync } from '@/presentation/outbox';
import { Action, Copy, Loading, Page, Title, font, palette } from '@/presentation/ui';

export const unstable_settings = { anchor: '(journal)' };

function ScreenFailure({ retry }: ErrorBoundaryProps) {
  const { api } = useCapsuleSession();
  useEffect(() => {
    // Count a render failure only. Never forward the exception, route or screen data.
    void api.reportCrash().catch(() => undefined);
  }, [api]);
  return <Page>
    <Title>Không hiển thị được màn hình</Title>
    <Copy>Hãy thử tải lại hoặc quay lại trang chính.</Copy>
    <Action label="Tải lại" onPress={() => void retry()} />
    <Action label="Về trang chính" subtle onPress={() => router.replace('/')} />
  </Page>;
}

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
    <Stack unstable_screenErrorBoundary={ScreenFailure} screenOptions={{
      headerStyle: { backgroundColor: palette.white },
      headerTintColor: palette.ink,
      headerShadowVisible: false,
      headerTitleStyle: { fontFamily: font.bold, fontSize: 17 },
      headerTitleAlign: 'center',
      headerBackButtonDisplayMode: 'minimal',
      contentStyle: { backgroundColor: palette.white },
    }}>
      <Stack.Screen name="(journal)" options={{ title: 'Hộp thời gian', headerShown: false }} />
      <Stack.Screen name="journeys/index" options={{ title: 'Hành trình của tôi' }} />
      <Stack.Screen name="journeys/new" options={{ title: 'Tạo hành trình' }} />
      <Stack.Screen name="create" options={{ title: 'Chôn hộp' }} />
      <Stack.Screen name="drafts" options={{ title: 'Bản nháp' }} />
      <Stack.Screen name="notifications" options={{ title: 'Thông báo' }} />
      <Stack.Screen name="library" options={{ title: 'Tìm hộp' }} />
      <Stack.Screen name="meetups/index" options={{ title: 'Hẹn mở ở hai nơi' }} />
      <Stack.Screen name="meetups/new" options={{ title: 'Tạo cuộc hẹn' }} />
      <Stack.Screen name="meetups/[id]" options={{ title: 'Cuộc hẹn' }} />
      <Stack.Screen name="invite" options={{ title: 'Nhận lời mời' }} />
      <Stack.Screen name="sent-invitations" options={{ title: 'Hộp đã gửi' }} />
      <Stack.Screen name="profile" options={{ title: 'Hồ sơ và cài đặt' }} />
      <Stack.Screen name="edit-profile" options={{ title: 'Chỉnh sửa hồ sơ' }} />
      <Stack.Screen name="blocks" options={{ title: 'Tài khoản đã chặn' }} />
      <Stack.Screen name="friends" options={{ title: 'Bạn bè' }} />
      <Stack.Screen name="admin" options={{ title: 'Kiểm duyệt' }} />
      <Stack.Screen name="capsule/[id]" options={{ title: 'Hộp thời gian' }} />
      <Stack.Screen name="polaroid/[id]" options={{ title: 'Thẻ Polaroid' }} />
    </Stack>
    <OpenPendingInvite />
    <OutboxSync />
    <NotificationRoutes />
  </QueryClientProvider>;
}

export default function Layout() {
  const [loaded, error] = useFonts({
    [font.body]: require('../../assets/fonts/Manrope_500Medium.ttf'),
    [font.medium]: require('../../assets/fonts/Manrope_600SemiBold.ttf'),
    [font.bold]: require('../../assets/fonts/Manrope_700Bold.ttf'),
    [font.title]: require('../../assets/fonts/Manrope_800ExtraBold.ttf'),
  });
  if (!loaded && !error) return <Loading />;
  return <SafeAreaProvider><StatusBar style="dark" /><AuthGate><Routes /></AuthGate></SafeAreaProvider>;
}
