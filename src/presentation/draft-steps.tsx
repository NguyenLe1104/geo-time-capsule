import { StyleSheet, Text, View } from 'react-native';

import type { DraftAudience, LocalDraft } from '@/domain/local-draft';
import { Action, Caption, Copy, Field, Title, palette } from './ui';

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

const choices: { key: AudienceChoice; label: string }[] = [
  { key: 'recipient', label: 'Riêng tư theo tên người dùng' },
  { key: 'self', label: 'Chỉ mình tôi' },
  { key: 'invitation', label: 'Riêng tư qua lời mời' },
  { key: 'public', label: 'Công khai' },
];

export function AudiencePicker({ choice, draft, choose, onName }: {
  choice?: AudienceChoice;
  draft: LocalDraft;
  choose: (choice: AudienceChoice) => void;
  onName: (name: string) => void;
}) {
  return <>
    <Caption>Chọn người có thể mở hộp trước khi viết lời nhắn.</Caption>
    {choices.map(({ key, label }) => <Action key={key} label={label}
      selected={key === choice} subtle={key !== choice} onPress={() => choose(key)} />)}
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
  progress: { gap: 8 },
  track: { flexDirection: 'row', gap: 6 },
  segment: { height: 4, borderRadius: 2, flex: 1, backgroundColor: palette.rule },
  filled: { backgroundColor: palette.leaf },
  step: { color: palette.leaf, fontSize: 14, fontWeight: '700' },
});
