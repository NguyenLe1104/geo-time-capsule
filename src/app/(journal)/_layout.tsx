import { Tabs } from 'expo-router';

import { JournalBar } from '@/presentation/journal';

export const unstable_settings = { initialRouteName: 'index' };

export default function JournalLayout() {
  return <Tabs backBehavior="initialRoute"
    screenOptions={{ headerShown: false }}
    tabBar={({ state }) => <JournalBar selected={state.routes[state.index].name} />}>
    <Tabs.Screen name="index" options={{ title: 'Trang chủ' }} />
    <Tabs.Screen name="explore" options={{ title: 'Quanh đây' }} />
    <Tabs.Screen name="inbox" options={{ title: 'Hộp thư' }} />
    <Tabs.Screen name="passport" options={{ title: 'Hộ chiếu' }} />
  </Tabs>;
}
