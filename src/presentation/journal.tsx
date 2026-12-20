import { router } from 'expo-router';
import { useState, type PropsWithChildren } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { palette, serif } from './ui';

const icons = {
  home: 'M3 10l9-7 9 7v11h-6v-7H9v7H3z',
  plus: 'M5 12h14M12 5v14',
  bell: 'M5 16h14l-2-4V9A5 5 0 0 0 7 9v3zm5 4q2 2 4 0M12 2v2',
  inbox: 'M3 7h18v13H3z M3 7l9 7 9-7 M6 4h12',
  route: 'M7 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0H17a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h10 M21 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  date: 'M3 6h18v15H3z M7 3v5 M17 3v5 M3 11h18 M8 16h2 M14 16h2',
  pin: 'M12 22S4 14 4 10a8 8 0 1 1 16 0c0 4-8 12-8 12z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  sent: 'M2 10l20-7-7 19-4-9-9-3z M11 13 22 3',
  drafts: 'M14 5H4v16h16V11 M9 12l10-10 3 3-10 10-4 1z',
  book: 'M5 4a2 2 0 0 1 2-2h12v16H7a2 2 0 0 0 0 4h12 M5 4v16 M9 7h6 M9 11h4',
  qr: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h3v3h4v4 M14 20h2 M21 14v1',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21a8 7 0 0 1 16 0z',
  arrow: 'M9 6l6 6-6 6',
};

export function Icon({ name, color = palette.forest }: { name: keyof typeof icons; color?: string }) {
  return <Svg width={23} height={23} viewBox="0 0 24 24" accessible={false}>
    <Path d={icons[name]} fill="none" stroke={color} strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} />
  </Svg>;
}

const destinations = [
  { name: 'index', label: 'Trang chủ', icon: 'home', path: '/' },
  { name: 'explore', label: 'Quanh đây', icon: 'pin', path: '/explore' },
  { name: 'create', label: 'Tạo hộp', icon: 'plus', path: '/create' },
  { name: 'inbox', label: 'Hộp thư', icon: 'inbox', path: '/inbox' },
  { name: 'passport', label: 'Hộ chiếu', icon: 'book', path: '/passport' },
] as const;

export function JournalBar({ selected }: { selected: string }) {
  const insets = useSafeAreaInsets();
  return <View style={[styles.bar, { paddingBottom: Math.max(6, insets.bottom), paddingLeft: insets.left, paddingRight: insets.right }]}>
    {destinations.map(item => {
      const active = selected === item.name;
      const create = item.name === 'create';
      return <Pressable key={item.name} accessibilityLabel={item.label} accessibilityRole={create ? 'button' : 'tab'}
        accessibilityState={create ? undefined : { selected: active }}
        style={styles.destination} onPress={() => {
          if (create) router.push('/create');
          else if (!active) router.navigate(item.path);
        }}>
        <View style={[styles.marker, active && styles.active, create && styles.create]}>
          <Icon name={item.icon} color={active ? palette.white : palette.ink} />
        </View>
        <Text style={[styles.navLabel, active && styles.current]}>{item.label}</Text>
      </Pressable>;
    })}
  </View>;
}

function Valley() {
  return <View accessible={false} importantForAccessibility="no-hide-descendants" pointerEvents="none">
    <Svg viewBox="0 0 360 115" width="100%" height={116} preserveAspectRatio="xMidYMax slice">
      <Rect width={360} height={115} fill={palette.forest} />
      <Circle cx={274} cy={52} r={37} fill="#F8C882" />
      <Path d="M0 46 29 34 68 54 119 41 151 58 205 29 238 50 260 40 281 53 331 21 360 33V115H0Z" fill="#729F80" />
      <Path d="M0 62 35 47 91 68 145 60 193 77 250 57 275 69 330 53 360 56V115H0Z" fill="#3D8067" />
      <Path d="M0 89Q54 61 140 83T298 73L360 60V115H0Z" fill="#0B372F" />
      <Path d="M0 99Q62 80 108 92T213 85T326 60" stroke="#F4D9A6" strokeDasharray="4 5" strokeWidth={1.7} fill="none" />
      <G transform="translate(291 33)">
        <Path d="M13 35S0 20 0 13A13 13 0 1 1 26 13C26 20 13 35 13 35Z" fill="#F78857" />
        <Circle cx={13} cy={13} r={5} fill="#FFF5D9" />
      </G>
      <Path d="M34 31q6-6 12 0 6-6 12 0 M62 21q4-4 9 0 4-4 8 0 M167 18q5-4 10 0 4-4 10 0" fill="none" stroke="#F4D9A6" strokeWidth={1.6} />
      <Path d="M17 115V78H6L21 46 36 78H25V115 M44 115V86H36L47 63 58 86H50V115 M334 115V64H322L338 29 355 64H342V115" fill="#0B372F" />
    </Svg>
  </View>;
}

export function Cover({ label, title, children }: PropsWithChildren<{ label: string; title: string }>) {
  return <View style={styles.cover}>
    <View style={styles.inner}>
      <Text style={styles.label}>{label}</Text>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
    </View>
    <Valley />
    <View style={styles.bottom}>{children}</View>
  </View>;
}

export function JournalLink({ icon, label, detail, onPress, warm, tile }: {
  icon: keyof typeof icons; label: string; detail?: string; onPress: () => void; warm?: boolean; tile?: boolean;
}) {
  const [pressed, setPressed] = useState(false);
  return <Pressable accessibilityRole="button" onPress={onPress} accessibilityLabel={detail ? label + '. ' + detail : label}
    onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)}
    style={[styles.link, tile && styles.tile, pressed && styles.pressed]}>
    <View style={[styles.icon, warm && styles.sun]}><Icon name={icon} color={warm ? palette.clay : palette.forest} /></View>
    <View style={styles.text}>
      <Text style={styles.name}>{label}</Text>
      {detail && <Text style={styles.detail}>{detail}</Text>}
    </View>
    {!tile && <Icon name="arrow" color={palette.muted} />}
  </Pressable>;
}

export function Spread({ children }: PropsWithChildren) {
  return <View style={styles.spread}>{children}</View>;
}

export function Stamp({ children }: PropsWithChildren) {
  return <View style={styles.stamp}><Text style={styles.stampText}>{children}</Text></View>;
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: palette.white, borderTopWidth: 1, borderColor: palette.rule, paddingTop: 6 },
  destination: { flex: 1, alignItems: 'center', gap: 3, minHeight: 50 },
  marker: { width: 42, height: 30, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  active: { backgroundColor: palette.forest },
  create: { backgroundColor: palette.warm },
  navLabel: { color: palette.muted, fontSize: 12, textAlign: 'center', fontWeight: '500' },
  current: { color: palette.forest, fontWeight: '700' },
  cover: { backgroundColor: palette.forest, borderRadius: 26, overflow: 'hidden' },
  inner: { paddingHorizontal: 21, paddingTop: 20, gap: 7 },
  label: { color: '#FFCF94', fontWeight: '700', textTransform: 'uppercase', fontSize: 12, letterSpacing: 1.8 },
  title: { color: palette.paper, fontWeight: '700', fontSize: 30, fontFamily: serif },
  bottom: { backgroundColor: '#0B372F', paddingHorizontal: 18, paddingBottom: 18, gap: 12 },
  link: { padding: 13, gap: 12, flexDirection: 'row', alignItems: 'center', backgroundColor: palette.white, borderRadius: 19, borderWidth: 1, borderColor: palette.rule },
  pressed: { opacity: 0.68 },
  tile: { flexDirection: 'column', alignItems: 'flex-start', flexBasis: 130, flexGrow: 1 },
  spread: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  text: { flexShrink: 1, flexGrow: 1, gap: 3, minWidth: 0 },
  name: { fontSize: 16, fontWeight: '700', color: palette.ink },
  detail: { fontSize: 14, lineHeight: 20, color: palette.muted },
  icon: { width: 41, height: 41, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.mint, borderRadius: 20 },
  sun: { backgroundColor: '#FBE9D5' },
  stamp: { alignSelf: 'flex-start', borderRadius: 11, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: '#FBE9D5' },
  stampText: { color: palette.clay, fontSize: 13, fontWeight: '700' },
});
