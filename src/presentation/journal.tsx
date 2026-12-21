import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState, type PropsWithChildren } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { font, palette } from './ui';

const icons = {
  home: 'M3 10l9-7 9 7v11h-6v-7H9v7H3z',
  plus: 'M5 12h14M12 5v14',
  bell: 'M5 16h14l-2-4V9A5 5 0 0 0 7 9v3zm5 4q2 2 4 0M12 2v2',
  inbox: 'M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2z M2 7l10 6 10-6',
  compass: 'M21 3l-7 18-4-7-7-4z',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 15v2',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M2 12h20 M12 2Q4 12 12 22Q20 12 12 2',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 6v6l4 2',
  search: 'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0 M16 16l5 5',
  check: 'M4 12l5 5L20 6',
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  list: 'M3 6h1m4 0h13M3 12h1m4 0h13M3 18h1m4 0h13',
  play: 'M6 3l14 9-14 9z',
  pause: 'M8 4v16M16 4v16',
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

export function Icon({ name, color = palette.primary }: { name: keyof typeof icons; color?: string }) {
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
        <View style={[styles.marker, create && styles.create]}>
          <Icon name={item.icon} color={create ? palette.white : active ? palette.primary : palette.muted} />
        </View>
        <Text style={[styles.navLabel, (active || create) && styles.current]}>{item.label}</Text>
      </Pressable>;
    })}
  </View>;
}

export function Brand({ name = 'Bến' }: { name?: string }) {
  return <View style={styles.brand}>
    <Svg viewBox="0 0 44 44" width={36} height={36} accessible={false}>
      <Path d="M2 22A20 20 0 0 1 42 22V36Q42 41 37 41H7Q2 41 2 36Z" fill={palette.primary} />
      <Circle cx={29} cy={14} r={5.6} fill={palette.sun} />
      <Path d="M2 21C15 17 21 35 42 21M2 29C15 25 21 43 42 29" fill="none" stroke="white" strokeWidth={3.25} />
    </Svg>
    <Text accessibilityRole="header" style={[styles.wordmark, name !== 'Bến' && { fontSize: 22, letterSpacing: -0.7, flexShrink: 1 }]}>{name}</Text>
  </View>;
}

export function Envelope({ waiting, opened }: { waiting?: boolean; opened?: boolean }) {
  const fold = opened ? '#8CCAC3' : waiting ? '#F7B777' : '#87B9ED';
  return <Svg width={52} height={49} viewBox="0 0 58 52" accessible={false}>
    <G transform={waiting ? 'rotate(7 28 25)' : 'rotate(-7 28 25)'}>
      {opened && <Path d="M4 14L25 3Q28 1 32 3L54 14V43H4Z" fill={fold} />}
      <Rect x={4} y={11} width={50} height={35} rx={6} fill={opened ? '#CEF0E9' : waiting ? '#FFDCB5' : '#C9E3FF'} />
      <Path d="M5 43L27 25L53 44Q52 46 48 46H10Q6 46 5 43" fill={fold} />
      <Path d="M5 15L25 31Q29 34 33 31L53 15Q52 11 48 11H10Q6 11 5 15" fill={opened ? '#DBF5EF' : waiting ? '#FFEDD8' : '#DFEFFF'} />
      <Circle cx={29} cy={30} r={7.6} fill={opened ? '#08776F' : waiting ? '#C85C24' : palette.primary} />
      <Path d={opened ? 'M25 30l3 3 5-6' : 'M29 26l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z'} stroke="white" strokeWidth={1.5} fill="none" />
    </G>
  </Svg>;
}

export function Cover({ label, title, children }: PropsWithChildren<{ label: string; title: string }>) {
  return <View style={styles.cover}>
    <Image source={require('../../assets/ben/coast.jpg')} style={StyleSheet.absoluteFill} accessible={false} />
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} accessible={false}>
      <Defs><LinearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor="#05223C" stopOpacity={0.15} />
        <Stop offset="1" stopColor="#05223C" stopOpacity={0.92} />
      </LinearGradient></Defs>
      <Rect width="100%" height="100%" fill="url(#shade)" />
    </Svg>
    <View style={styles.inner}>
      <Text style={styles.label}>{label}</Text>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      {children}
    </View>
  </View>;
}

export function JournalLink({ icon, label, detail, onPress, warm, tile }: {
  icon: keyof typeof icons; label: string; detail?: string; onPress: () => void; warm?: boolean; tile?: boolean;
}) {
  const [pressed, setPressed] = useState(false);
  return <Pressable accessibilityRole="button" onPress={onPress} accessibilityLabel={detail ? label + '. ' + detail : label}
    onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)}
    style={[styles.link, tile && styles.tile, pressed && styles.pressed]}>
    <View style={[styles.icon, warm && styles.sun]}><Icon name={icon} color={warm ? palette.amber : palette.primary} /></View>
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
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wordmark: { fontFamily: font.title, fontSize: 31, letterSpacing: -1.4, color: palette.ink },
  bar: { flexDirection: 'row', backgroundColor: palette.white, borderTopWidth: 1, borderColor: palette.rule, paddingTop: 8 },
  destination: { flex: 1, alignItems: 'center', gap: 4, minHeight: 52, paddingHorizontal: 1 },
  marker: { width: 38, height: 28, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  create: { marginTop: -15, height: 43, width: 43, borderRadius: 22, backgroundColor: palette.primary },
  navLabel: { color: palette.muted, fontSize: 11, textAlign: 'center', fontFamily: font.medium },
  current: { color: palette.primary, fontFamily: font.bold },
  cover: { backgroundColor: palette.primary, borderRadius: 23, overflow: 'hidden', minHeight: 224, justifyContent: 'flex-end' },
  inner: { padding: 20, paddingTop: 68, gap: 10 },
  label: { color: palette.white, fontFamily: font.bold, fontSize: 14 },
  title: { color: palette.white, fontSize: 25, fontFamily: font.title, letterSpacing: -0.7 },
  link: { paddingVertical: 11, gap: 13, flexDirection: 'row', alignItems: 'center', backgroundColor: palette.white },
  pressed: { opacity: 0.68 },
  tile: { flexDirection: 'column', alignItems: 'flex-start', flexBasis: 128, flexGrow: 1, padding: 14, borderRadius: 16, backgroundColor: palette.surface },
  spread: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  text: { flexShrink: 1, flexGrow: 1, gap: 3, minWidth: 0 },
  name: { fontSize: 16, fontFamily: font.bold, color: palette.ink },
  detail: { fontFamily: font.body, fontSize: 14, lineHeight: 20, color: palette.muted },
  icon: { width: 41, height: 41, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.soft, borderRadius: 14 },
  sun: { backgroundColor: palette.peach },
  stamp: { alignSelf: 'flex-start', borderRadius: 11, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: palette.soft },
  stampText: { color: palette.primary, fontSize: 13, fontFamily: font.bold },
});
