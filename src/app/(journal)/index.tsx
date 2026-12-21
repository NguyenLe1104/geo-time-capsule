import { useQuery } from '@tanstack/react-query';
import { router, useIsFocused } from 'expo-router';
import { Pressable, View } from 'react-native';

import { useCapsuleSession } from '@/presentation/auth';
import { HomeActions } from '@/presentation/home-actions';
import { Brand, Icon, JournalLink } from '@/presentation/journal';
import { NoticeLink } from '@/presentation/notice';
import { Action, Caption, Heading, Loading, Page, Problem, palette } from '@/presentation/ui';

export default function Home() {
  const { api } = useCapsuleSession();
  const focused = useIsFocused();
  const profile = useQuery({ queryKey: ['profile'], queryFn: api.me });
  return <Page cover>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ flex: 1 }}>
        <Brand />
        {profile.data && <Caption>@{profile.data.username}</Caption>}
      </View>
      <NoticeLink focused={focused && !!profile.data} />
      <Pressable accessibilityRole="button" accessibilityLabel="Hồ sơ và cài đặt" onPress={() => router.push('/profile')}
        style={{ backgroundColor: palette.soft, borderRadius: 24, padding: 13 }}><Icon name="user" /></Pressable>
    </View>
    {profile.isPending && <Loading />}
    <Problem error={profile.error} />
    {profile.isError && <Action label="Tải lại hồ sơ" subtle onPress={() => void profile.refetch()} />}
    {profile.data && <HomeActions key={profile.data.id} owner={profile.data.id} focused={focused} />}
    <Heading>Cùng bạn bè</Heading>
    <JournalLink icon="qr" label="Nhận lời mời" warm onPress={() => router.push('/invite')} />
    <JournalLink icon="date" label="Hẹn mở ở hai nơi" detail="Hai người, hai điểm, một giờ hẹn" onPress={() => router.push('/meetups')} />
    <JournalLink icon="route" label="Hành trình của tôi" detail="Hộp nhóm, chuỗi điểm và mã QR" onPress={() => router.push('/journeys')} />
    <JournalLink icon="user" label="Bạn bè" onPress={() => router.push('/friends')} />
  </Page>;
}
