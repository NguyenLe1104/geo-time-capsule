import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { finishFirstSteps, needsFirstSteps } from '@/data/auth-onboarding';
import { JournalLink } from './journal';
import { Caption, Heading, font, palette } from './ui';

export function FirstSteps({ owner }: { owner: string }) {
  const [show, setShow] = useState(() => needsFirstSteps(owner));
  if (!show) return null;
  function finish() {
    setShow(false);
    try {
      finishFirstSteps(owner);
    } catch {
      // Close for this visit even if the device cannot save the preference.
    }
  }
  return <View style={{ gap: 4 }}>
    <Heading>Bắt đầu từ đâu?</Heading>
    <Caption>Gửi một hộp cho chính mình hoặc hẹn bạn bè đến một địa điểm. Bạn chỉ cần bật vị trí khi chọn điểm hoặc mở hộp.</Caption>
    <JournalLink icon="user" label="Đặt tên và chọn ảnh đại diện" detail="Chọn ai có thể xem hồ sơ của bạn"
      onPress={() => { finish(); router.push('/edit-profile'); }} />
    <JournalLink icon="inbox" label="Tôi có mã lời mời" onPress={() => { finish(); router.push('/invite'); }} />
    <Pressable accessibilityRole="button" onPress={finish} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
      <Text style={{ color: palette.primary, fontFamily: font.bold, fontSize: 15 }}>Đã hiểu</Text>
    </Pressable>
  </View>;
}
