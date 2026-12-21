import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeInDown, ReduceMotion } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import type { CapsuleContent } from '@/domain/capsule';
import { Icon } from './journal';
import { Caption, Title, font, palette } from './ui';

const reveal = FadeInDown.duration(240).easing(Easing.bezier(0.23, 1, 0.32, 1)).reduceMotion(ReduceMotion.System);

function Seal() {
  return <View style={styles.seal} accessible={false} importantForAccessibility="no-hide-descendants">
    <Svg width={74} height={74} viewBox="0 0 80 80" accessible={false}>
      <Circle cx={40} cy={40} r={38} fill={palette.white} stroke={palette.primary} strokeWidth={2} />
      <Circle cx={40} cy={40} r={33} fill="none" stroke={palette.primary} strokeDasharray="2 2" />
      <Path d="M29 33a11 11 0 1 1 22 0M40 14v4M23 19l4 4M57 19l-4 4M18 32q6-5 11 0t11 0 11 0 11 0M21 39q5-4 10 0t10 0 10 0 9 0"
        fill="none" stroke={palette.primary} strokeWidth={2} strokeLinecap="round" />
    </Svg>
    <Text allowFontScaling={false} style={styles.mark}>BẾN</Text>
  </View>;
}

export function MemoryHeader({ content, updatedAt, onError }: {
  content: CapsuleContent; updatedAt: number; onError: () => void;
}) {
  const [whole, setWhole] = useState(false);
  return <Animated.View entering={reveal} style={styles.header}>
    {content.photo_url && <Pressable accessibilityRole="button"
      accessibilityLabel={whole ? 'Thu gọn ảnh kỷ niệm' : 'Xem trọn ảnh kỷ niệm'}
      accessibilityState={{ expanded: whole }} onPress={() => setWhole(!whole)} style={styles.photo}>
      <Image key={updatedAt} source={content.photo_url} accessible={false} cachePolicy="none"
        contentFit={whole ? 'contain' : 'cover'} style={StyleSheet.absoluteFill} onError={onError} />
      {!whole && <Seal />}
    </Pressable>}
    {content.unlocked_at && <Caption>Mở ngày {new Date(content.unlocked_at).toLocaleDateString('vi-VN')}</Caption>}
    <Title>{content.title}</Title>
    {content.sender_username && <View style={styles.sender}>
      <Icon name="user" />
      <Text style={styles.name}>@{content.sender_username}</Text>
    </View>}
  </Animated.View>;
}

const styles = StyleSheet.create({
  header: { gap: 10 },
  photo: { width: '100%', aspectRatio: 1.13, borderRadius: 22, backgroundColor: palette.surface, overflow: 'hidden' },
  seal: { position: 'absolute', bottom: 10, right: 10, transform: [{ rotate: '13deg' }] },
  mark: { position: 'absolute', top: 42, alignSelf: 'center', fontFamily: font.title, color: palette.primary, fontSize: 11, letterSpacing: 1 },
  sender: { flexDirection: 'row', gap: 7, alignItems: 'center' },
  name: { color: palette.body, fontFamily: font.bold, flexShrink: 1, fontSize: 14 },
});
