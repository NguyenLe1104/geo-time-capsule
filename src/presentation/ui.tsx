import { useState, type PropsWithChildren } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const palette = {
  paper: '#FAF7EF', forest: '#12493D', ink: '#14372F', leaf: '#316653', mint: '#E3EEE3',
  warm: '#F6BB74', clay: '#94471F', muted: '#536860', rule: '#DDE1D4', white: '#FFFEFA',
};
export const serif = Platform.select({ ios: 'Georgia', default: 'serif' });

export function Page({ children, cover }: PropsWithChildren<{ cover?: boolean }>) {
  const insets = useSafeAreaInsets();
  return <ScrollView style={styles.page} keyboardShouldPersistTaps="handled"
    keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets
    contentContainerStyle={[styles.container, {
      paddingTop: cover ? insets.top + 18 : 14, paddingBottom: insets.bottom + 38,
      paddingLeft: insets.left + 18, paddingRight: insets.right + 18,
    }]}>{children}</ScrollView>;
}

export function Title({ children }: PropsWithChildren) {
  return <Text accessibilityRole="header" style={styles.title}>{children}</Text>;
}

export function Heading({ children }: PropsWithChildren) {
  return <Text accessibilityRole="header" style={styles.heading}>{children}</Text>;
}

export function Caption({ children }: PropsWithChildren) {
  return <Text style={styles.caption}>{children}</Text>;
}

export function Copy({ children }: PropsWithChildren) {
  return <Text style={styles.copy}>{children}</Text>;
}

export function Action({ label, onPress, disabled, subtle, warm, selected }: {
  label: string; onPress: () => void; disabled?: boolean; subtle?: boolean; warm?: boolean; selected?: boolean;
}) {
  const [pressed, setPressed] = useState(false);
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled, selected }} disabled={disabled} onPress={onPress}
    onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)}
    style={[styles.action, subtle && styles.subtle, warm && styles.warm, (pressed || disabled) && styles.dim]}>
    <Text style={[styles.actionText, (subtle || warm) && styles.subtleText]}>{label}</Text>
  </Pressable>;
}

export function Field(props: TextInputProps) {
  const { accessibilityLabel, placeholder } = props;
  return <View style={{ gap: 6 }}>
    {!!accessibilityLabel && <Text accessible={false} importantForAccessibility="no" style={styles.fieldLabel}>{accessibilityLabel}</Text>}
    <TextInput placeholderTextColor="#62746B" {...props}
      placeholder={placeholder === accessibilityLabel ? undefined : placeholder}
      style={[styles.field, props.multiline && styles.multiline, props.style]} />
  </View>;
}

export function Group({ children }: PropsWithChildren) {
  return <View style={styles.group}>{children}</View>;
}

export function Tabs({ labels, selected, onSelect }: { labels: string[]; selected: number; onSelect: (index: number) => void }) {
  return <View style={styles.tabs} accessibilityRole="tablist">
    {labels.map((label, i) => <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: i === selected }}
      style={[styles.tab, selected === i && styles.selectedTab]} onPress={() => onSelect(i)}>
      <Text style={[styles.actionText, selected !== i && styles.subtleText]}>{label}</Text>
    </Pressable>)}
  </View>;
}

export function Problem({ error }: { error: unknown }) {
  if (!error) return null;
  return <Text accessibilityRole="alert" style={styles.error}>{error instanceof Error ? error.message : 'Đã xảy ra lỗi.'}</Text>;
}

export function Loading() {
  return <ActivityIndicator accessibilityLabel="Đang tải" color={palette.forest} />;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: palette.paper },
  container: { gap: 14, width: '100%', maxWidth: 650, alignSelf: 'center' },
  title: { color: palette.ink, fontSize: 31, fontWeight: '700', fontFamily: serif },
  heading: { color: palette.ink, fontSize: 19, fontWeight: '700' },
  caption: { color: palette.muted, fontSize: 14, lineHeight: 21 },
  copy: { color: palette.ink, fontSize: 16, lineHeight: 24 },
  action: { backgroundColor: palette.forest, paddingVertical: 13, paddingHorizontal: 16, minHeight: 48, borderRadius: 16, justifyContent: 'center' },
  actionText: { color: '#fff', fontSize: 16, fontWeight: '700', textAlign: 'center' },
  subtle: { backgroundColor: palette.mint },
  warm: { backgroundColor: palette.warm },
  subtleText: { color: palette.ink },
  dim: { opacity: 0.56 },
  fieldLabel: { fontSize: 15, color: palette.ink, fontWeight: '600' },
  field: { borderColor: '#95A599', borderWidth: 1, borderRadius: 13, padding: 14, color: palette.ink, backgroundColor: '#fff', fontSize: 16, minHeight: 50 },
  multiline: { minHeight: 108, textAlignVertical: 'top' },
  group: { padding: 16, backgroundColor: palette.white, borderRadius: 20, gap: 11, borderWidth: 1, borderColor: palette.rule },
  tabs: { backgroundColor: palette.mint, flexDirection: 'row', padding: 4, borderRadius: 18, gap: 3, flexWrap: 'wrap' },
  tab: { minHeight: 48, padding: 9, borderRadius: 14, justifyContent: 'center', flexGrow: 1, flexShrink: 1, flexBasis: 110 },
  selectedTab: { backgroundColor: palette.forest },
  error: { color: '#922B1F', fontSize: 15, lineHeight: 22 },
});
