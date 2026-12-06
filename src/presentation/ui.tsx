import { useState, type PropsWithChildren } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

export function Page({ children }: PropsWithChildren) {
  return <ScrollView style={styles.page} contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">{children}</ScrollView>;
}

export function Title({ children }: PropsWithChildren) {
  return <Text accessibilityRole="header" style={styles.title}>{children}</Text>;
}

export function Copy({ children }: PropsWithChildren) {
  return <Text style={styles.copy}>{children}</Text>;
}

export function Action({ label, onPress, disabled, subtle }: { label: string; onPress: () => void; disabled?: boolean; subtle?: boolean }) {
  const [pressed, setPressed] = useState(false);
  // NativeWind's JSX runtime drops function-style `style` on Pressable, so keep the style static.
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)}
    style={[styles.action, subtle && styles.subtle, (pressed || disabled) && styles.dim]}>
    <Text style={[styles.actionText, subtle && styles.subtleText]}>{label}</Text>
  </Pressable>;
}

export function Field(props: TextInputProps) {
  return <TextInput placeholderTextColor="#687971" {...props} style={[styles.field, props.multiline && styles.multiline, props.style]} />;
}

export function Group({ children }: PropsWithChildren) {
  return <View style={styles.group}>{children}</View>;
}

export function Problem({ error }: { error: unknown }) {
  if (!error) return null;
  return <Text accessibilityRole="alert" style={styles.error}>{error instanceof Error ? error.message : 'Đã xảy ra lỗi.'}</Text>;
}

export function Loading() {
  return <ActivityIndicator accessibilityLabel="Đang tải" color="#126452" />;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F4F7F1' },
  container: { padding: 20, paddingBottom: 40, gap: 14, width: '100%', maxWidth: 620, alignSelf: 'center' },
  title: { color: '#102F28', fontSize: 34, fontWeight: '800', lineHeight: 40 },
  copy: { color: '#293D35', fontSize: 16, lineHeight: 24 },
  action: { backgroundColor: '#126452', padding: 14, minHeight: 46, borderRadius: 13, justifyContent: 'center' },
  actionText: { color: '#fff', fontSize: 16, fontWeight: '700', textAlign: 'center' },
  subtle: { backgroundColor: '#E3EEE6' },
  subtleText: { color: '#164336' },
  dim: { opacity: 0.55 },
  field: { borderColor: '#97ACA2', borderWidth: 1, borderRadius: 10, padding: 13, color: '#102F28', backgroundColor: '#fff', fontSize: 16, minHeight: 46 },
  multiline: { minHeight: 100, textAlignVertical: 'top' },
  group: { padding: 16, backgroundColor: '#fff', borderRadius: 15, gap: 10 },
  error: { color: '#8A2224', fontSize: 15 },
});
