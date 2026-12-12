import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/global.css';
import '@/data/nearby-alerts';
import { AuthGate } from '@/presentation/auth';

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
      <Stack.Screen name="inbox" options={{ title: 'Hộp đến' }} />
      <Stack.Screen name="passport" options={{ title: 'Hộ chiếu Ký ức' }} />
      <Stack.Screen name="capsule/[id]" options={{ title: 'Hộp thời gian' }} />
    </Stack>
  </QueryClientProvider>;
}

export default function Layout() {
  return <SafeAreaProvider><AuthGate><Routes /></AuthGate></SafeAreaProvider>;
}
