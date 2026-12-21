import { useState, type PropsWithChildren } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const palette = {
  white: '#FFFFFF', ink: '#141D2D', body: '#293342', muted: '#606D7D', rule: '#E4EAF1',
  primary: '#1067AD', soft: '#EDF5FC', surface: '#F3F6F9',
  sun: '#FFDA67', peach: '#FFF0DF', amber: '#93461A', danger: '#AF3228', coral: '#F3673F',
};

export const font = {
  body: 'ManropeMedium', medium: 'ManropeSemiBold', bold: 'ManropeBold', title: 'ManropeExtraBold',
};

export function Page({ children, cover }: PropsWithChildren<{ cover?: boolean }>) {
  const insets = useSafeAreaInsets();
  return <ScrollView style={styles.page} keyboardShouldPersistTaps="handled"
    keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets
    contentContainerStyle={[styles.container, {
      paddingTop: cover ? insets.top + 9 : 14, paddingBottom: insets.bottom + 38,
      paddingLeft: insets.left + 20, paddingRight: insets.right + 20,
    }]}>{children}</ScrollView>;
}

export function Title({ children }: PropsWithChildren) {
  return <Text accessibilityRole="header" style={styles.title}>{children}</Text>;
}

export function Heading({ children }: PropsWithChildren) {
  return <Text accessibilityRole="header" style={styles.heading}>{children}</Text>;
}

export function Caption({ children, announce }: PropsWithChildren<{ announce?: boolean }>) {
  return <Text accessibilityLiveRegion={announce ? 'polite' : undefined} style={styles.caption}>{children}</Text>;
}

export function Copy({ children }: PropsWithChildren) {
  return <Text style={styles.copy}>{children}</Text>;
}

export function Action({ label, onPress, disabled, subtle, warm, selected, destructive }: {
  label: string; onPress: () => void; disabled?: boolean; subtle?: boolean; warm?: boolean; selected?: boolean; destructive?: boolean;
}) {
  const [pressed, setPressed] = useState(false);
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled, selected }} disabled={disabled} onPress={onPress}
    onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)}
    style={[styles.action, subtle && styles.subtle, warm && styles.warm, destructive && styles.destructive, pressed && styles.pressed, disabled && styles.dim]}>
    <Text style={[styles.actionText, subtle && styles.subtleText, warm && styles.warmText, destructive && styles.dangerText]}>{label}</Text>
  </Pressable>;
}

export function Field(props: TextInputProps) {
  const { accessibilityLabel, placeholder, onFocus, onBlur } = props;
  const [focused, setFocused] = useState(false);
  return <View style={{ gap: 6 }}>
    {!!accessibilityLabel && <Text accessible={false} importantForAccessibility="no" style={styles.fieldLabel}>{accessibilityLabel}</Text>}
    <TextInput placeholderTextColor={palette.muted} {...props}
      onFocus={event => { setFocused(true); onFocus?.(event); }}
      onBlur={event => { setFocused(false); onBlur?.(event); }}
      placeholder={placeholder === accessibilityLabel ? undefined : placeholder}
      style={[styles.field, focused && styles.focused, props.multiline && styles.multiline, props.style]} />
  </View>;
}

export function Group({ children }: PropsWithChildren) {
  return <View style={styles.group}>{children}</View>;
}

export function Tabs({ labels, selected, onSelect }: { labels: string[]; selected: number; onSelect: (index: number) => void }) {
  return <View style={styles.tabs} accessibilityRole="tablist">
    {labels.map((label, i) => <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: i === selected }}
      style={[styles.tab, selected === i && styles.selectedTab]} onPress={() => onSelect(i)}>
      <Text style={[styles.tabText, selected === i && styles.activeTabText]}>{label}</Text>
    </Pressable>)}
  </View>;
}

export function Problem({ error }: { error: unknown }) {
  if (!error) return null;
  return <Text accessibilityRole="alert" style={styles.error}>{error instanceof Error ? error.message : 'Đã xảy ra lỗi.'}</Text>;
}

export function Loading() {
  return <ActivityIndicator accessibilityLabel="Đang tải" color={palette.primary} />;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: palette.white },
  container: { gap: 15, width: '100%', maxWidth: 650, alignSelf: 'center' },
  title: { color: palette.ink, fontSize: 27, letterSpacing: -0.8, fontFamily: font.title },
  heading: { color: palette.ink, fontSize: 19, letterSpacing: -0.45, fontFamily: font.title },
  caption: { color: palette.muted, fontSize: 14, lineHeight: 21, fontFamily: font.body },
  copy: { color: palette.body, fontSize: 16, lineHeight: 26, fontFamily: font.body },
  action: { backgroundColor: palette.primary, paddingVertical: 13, paddingHorizontal: 16, minHeight: 52, borderRadius: 16, justifyContent: 'center' },
  actionText: { color: palette.white, fontSize: 16, fontFamily: font.bold, textAlign: 'center', letterSpacing: -0.2 },
  subtle: { backgroundColor: palette.soft, minHeight: 48 },
  subtleText: { color: palette.primary },
  warm: { backgroundColor: palette.sun },
  warmText: { color: palette.ink },
  destructive: { backgroundColor: '#FFF1EF' },
  dangerText: { color: palette.danger },
  pressed: { opacity: 0.78, transform: [{ scale: 0.985 }] },
  dim: { opacity: 0.5 },
  fieldLabel: { fontSize: 14, color: palette.ink, fontFamily: font.bold },
  field: { borderColor: palette.surface, borderWidth: 1.5, borderRadius: 14, padding: 13, color: palette.ink,
    backgroundColor: palette.surface, fontFamily: font.body, fontSize: 16, minHeight: 52 },
  focused: { backgroundColor: palette.white, borderColor: palette.primary },
  multiline: { minHeight: 118, textAlignVertical: 'top' },
  group: { padding: 16, backgroundColor: palette.white, borderRadius: 18, gap: 12, borderWidth: 1, borderColor: palette.rule },
  tabs: { backgroundColor: palette.surface, flexDirection: 'row', padding: 4, borderRadius: 16, gap: 3, flexWrap: 'wrap' },
  tab: { minHeight: 44, padding: 8, borderRadius: 12, justifyContent: 'center', flex: 1, minWidth: 88 },
  selectedTab: { backgroundColor: palette.white },
  tabText: { textAlign: 'center', fontSize: 14, fontFamily: font.medium, color: palette.muted },
  activeTabText: { fontFamily: font.bold, color: palette.primary },
  error: { color: palette.danger, fontSize: 15, lineHeight: 22, fontFamily: font.medium },
});
