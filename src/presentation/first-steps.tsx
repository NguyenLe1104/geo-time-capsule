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
    <Caption>Viết lời nhắn, chọn nơi và giờ mở. Đến giờ hẹn, người nhận cần đến đúng nơi và cho phép kiểm tra vị trí để mở hộp.</Caption>
    <JournalLink icon="plus" label="Tạo hộp đầu tiên" detail="Gửi cho mình hoặc một người bạn"
      onPress={() => router.push('/create')} />
    <JournalLink icon="user" label="Đặt tên và chọn ảnh đại diện" detail="Chọn ai có thể xem hồ sơ của bạn"
      onPress={() => router.push('/edit-profile')} />
    <JournalLink icon="inbox" label="Tôi có mã lời mời" onPress={() => router.push('/invite')} />
    <Pressable accessibilityRole="button" onPress={finish} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
      <Text style={{ color: palette.primary, fontFamily: font.bold, fontSize: 15 }}>Ẩn hướng dẫn</Text>
    </Pressable>
  </View>;
}
