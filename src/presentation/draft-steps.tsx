import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { DraftAudience, LocalDraft } from '@/domain/local-draft';
import { Icon } from './journal';
import { font, Caption, Copy, Field, Title, palette } from './ui';

export type AudienceChoice = DraftAudience | 'self';

export function DraftStep({ number, title }: { number: 1 | 2 | 3 | 4; title: string }) {
  return <View style={styles.progress}>
    <View style={styles.track} accessible={false}>
      {[1, 2, 3, 4].map(i => <View key={i} style={[styles.segment, i <= number && styles.filled]} />)}
    </View>
    <Text accessibilityLiveRegion="polite" style={styles.step}>Bước {number} / 4</Text>
    <Title>{title}</Title>
  </View>;
}

const choices: { key: AudienceChoice; label: string; icon: 'user' | 'lock' | 'inbox' | 'globe' }[] = [
  { key: 'recipient', icon: 'user', label: 'Riêng tư theo tên người dùng' },
  { key: 'self', icon: 'lock', label: 'Chỉ mình tôi' },
  { key: 'invitation', icon: 'inbox', label: 'Riêng tư qua lời mời' },
  { key: 'public', icon: 'globe', label: 'Công khai' },
];

export function AudiencePicker({ choice, draft, choose, onName }: {
  choice?: AudienceChoice;
  draft: LocalDraft;
  choose: (choice: AudienceChoice) => void;
  onName: (name: string) => void;
}) {
  return <>
    <Caption>Chọn người có thể mở hộp trước khi viết lời nhắn.</Caption>
    {choices.map(({ key, label, icon }) => <Pressable key={key} accessibilityLabel={label}
      accessibilityRole="radio" accessibilityState={{ checked: key === choice }}
      style={[styles.choice, key === choice && styles.chosen]} onPress={() => choose(key)}>
      <Icon name={icon} color={key === choice ? palette.primary : palette.muted} />
      <Text style={styles.name}>{label}</Text>
      {key === choice ? <Icon name="check" /> : <View style={styles.radio} />}
    </Pressable>)}
    {choice === 'public' && <Copy>Người lạ cũng có thể tìm và mở hộp nếu đến đúng nơi, đúng giờ.</Copy>}
    {choice === 'self' && <Copy>Hộp riêng tư chỉ dành cho @{draft.username}.</Copy>}
    {choice === 'invitation' && <Copy>Chưa biết tên tài khoản? Bạn có thể để trống. Hộp chỉ được chôn sau khi bạn xác nhận người nhận mã.</Copy>}
    {(choice === 'recipient' || choice === 'invitation') &&
      <Field accessibilityLabel={choice === 'recipient' ? 'Tên người nhận' : 'Tên người nhận (không bắt buộc)'}
        testID="draft-recipient" value={draft.username} placeholder="Tên tài khoản"
        autoCapitalize="none" autoCorrect={false} onChangeText={onName} />}
  </>;
}

const styles = StyleSheet.create({
  progress: { gap: 10 },
  choice: { flexDirection: 'row', gap: 13, alignItems: 'center', minHeight: 66, padding: 15, borderRadius: 17, borderWidth: 1.5, borderColor: palette.rule },
  chosen: { borderColor: palette.primary, backgroundColor: palette.soft },
  radio: { width: 21, height: 21, borderWidth: 1.5, borderColor: palette.muted, borderRadius: 11 },
  name: { flex: 1, fontFamily: font.bold, fontSize: 16, color: palette.ink },
  track: { flexDirection: 'row', gap: 6 },
  segment: { height: 4, borderRadius: 2, flex: 1, backgroundColor: palette.rule },
  filled: { backgroundColor: palette.primary },
  step: { color: palette.primary, fontSize: 14, fontFamily: font.bold },
});
