import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState, type PropsWithChildren, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import type { InboxItem } from '@/domain/capsule';
import { highlight, type Memory } from '@/domain/journal';
import { inboxLabels } from '@/domain/mailbox';
import { useCapsuleSession } from './auth';
import { Envelope, Icon, JournalLink } from './journal';
import { Caption, Heading, font, palette } from './ui';

function openMemory(id: string) {
  router.push({ pathname: '/capsule/[id]', params: { id } });
}

export function MailRow({ item, label, onPress, compact }: {
  item: InboxItem; label: string; onPress: () => void; compact?: boolean;
}) {
  const due = item.status === 'due';
  const state = inboxLabels[item.status].stamp;
  const date = new Date(item.unlock_at).toLocaleString('vi-VN', {
    hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'numeric', year: 'numeric',
  });
  if (compact) return <Pressable style={[styles.row, styles.compact]} accessibilityRole="button"
    accessibilityLabel={item.title + '. ' + state + '. ' + date} accessibilityHint={label} onPress={onPress}>
    <Envelope waiting={!due} />
    <View style={styles.summary}>
      <Text style={styles.name} numberOfLines={2}>{item.title}</Text>
      <Text style={[styles.meta, due && styles.due]}>{due ? state : 'Mở từ ' + date}</Text>
    </View>
    <Icon name="arrow" color={palette.muted} />
  </Pressable>;
  return <View style={styles.row}>
    <Envelope waiting={item.status === 'not_due'} opened={item.status === 'opened'} />
    <View style={styles.summary}>
      <Text accessibilityRole="header" style={styles.name}>{item.title}</Text>
      <Text style={[styles.meta, due && styles.due]}>{state} · Giờ mở {date}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={label + '. ' + item.title}
        onPress={onPress} style={styles.link}>
        <Text style={styles.linkText}>{label}</Text><Icon name="arrow" />
      </Pressable>
    </View>
  </View>;
}

// A date illustration, not a substitute photo. Lists never request media URLs per row.
function DateArt({ openedAt, variant, large }: { openedAt: string; variant: number; large?: boolean }) {
  const date = new Date(openedAt);
  const [sky, ocean, hills] = [
    ['#DBEDFB', '#2779B1', 'M0 72Q45 45 98 64T200 58V110H0Z'],
    ['#E4F3EE', '#227D7B', 'M0 81L62 49L92 60L140 32L200 61V110H0Z'],
    ['#FFEAD6', '#AD5A3F', 'M0 69Q30 45 54 68Q91 41 120 66Q162 39 200 68V110H0Z'],
  ][variant % 3];
  return <View style={[styles.art, { backgroundColor: sky }, large && styles.tall]} accessible={false} importantForAccessibility="no-hide-descendants">
    <Svg viewBox="0 0 200 110" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" style={StyleSheet.absoluteFill}>
      <Circle cx={132} cy={39} r={20} fill={palette.sun} />
      <Path d={hills} fill={ocean} opacity={0.38} />
      <Path d="M0 81Q45 94 98 74T200 71V110H0Z" fill={ocean} />
      <Path d="M108 88q12-6 23 0t23 0M134 98h18" fill="none" stroke="white" opacity={0.6} strokeLinecap="round" strokeWidth={2} />
    </Svg>
    <Text style={[styles.number, large && styles.largeNumber]}>{date.getDate()}/{date.getMonth() + 1}</Text>
  </View>;
}

export function MemoryTile({ entry, rail, index }: { entry: Memory; rail?: boolean; index: number }) {
  return <Pressable accessibilityRole="button" onPress={() => openMemory(entry.capsule_id)}
    accessibilityLabel={entry.title + ', ' + new Date(entry.unlocked_at).toLocaleDateString('vi-VN')}
    style={rail ? styles.railItem : styles.tile}>
    <DateArt openedAt={entry.unlocked_at} variant={index} />
    <Text style={styles.name} numberOfLines={2}>{entry.title}</Text>
    <Caption>{new Date(entry.unlocked_at).getFullYear()}</Caption>
  </Pressable>;
}

function Featured({ entry }: { entry: Memory }) {
  const { api } = useCapsuleSession();
  const [failed, setFailed] = useState(false);
  // Only request one already-unlocked photo. Drop the signed URL when the cover loses focus.
  const photo = useQuery({
    queryKey: ['passport', 'cover', entry.capsule_id],
    queryFn: async () => (await api.content(entry.capsule_id)).photo_url ?? null,
    retry: false, gcTime: 0, refetchOnMount: 'always',
  });
  const visible = photo.isSuccess && photo.isFetchedAfterMount && photo.data && !failed;
  return <Pressable accessibilityRole="button" accessibilityLabel={'Đọc lại ' + entry.title}
    style={styles.hero} onPress={() => openMemory(entry.capsule_id)}>
    {visible ? <Image source={photo.data} contentFit="cover" cachePolicy="none"
      onError={() => setFailed(true)} style={StyleSheet.absoluteFill} /> :
      <DateArt openedAt={entry.unlocked_at} variant={0} large />}
    <Svg height="100%" width="100%" style={StyleSheet.absoluteFill} accessible={false}>
      <Defs><LinearGradient id="memoryShade" x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor="#061E32" stopOpacity={0} />
        <Stop offset="0.64" stopColor="#061E32" stopOpacity={0.66} />
        <Stop offset="1" stopColor="#061E32" stopOpacity={0.95} />
      </LinearGradient></Defs>
      <Rect width="100%" height="100%" fill="url(#memoryShade)" />
    </Svg>
    <View style={styles.overlay}>
      <Text style={styles.heroLabel}>Kỷ niệm · {new Date(entry.unlocked_at).toLocaleDateString('vi-VN')}</Text>
      <View style={styles.between}>
        <Text style={styles.heroTitle} numberOfLines={3}>{entry.title}</Text>
        <Icon name="arrow" color={palette.white} />
      </View>
    </View>
  </Pressable>;
}

export function HomeJournal({ focused, children, fallback }: PropsWithChildren<{ focused: boolean; fallback: ReactNode }>) {
  const { api } = useCapsuleSession();
  const latest = useQuery({ queryKey: ['passport', 'latest'], queryFn: () => api.passport(), enabled: focused });
  const entries = latest.isSuccess ? latest.data : [];
  const first = highlight(entries, new Date());
  const rest = entries.filter(item => item !== first).slice(0, 6);
  return <>
    {first && focused && !latest.isFetching ? <Featured key={first.capsule_id} entry={first} /> : fallback}
    {latest.isError && <JournalLink icon="book" label="Thử tải lại kỷ niệm" onPress={() => void latest.refetch()} />}
    {children}
    {!!rest.length && <>
      <View style={styles.between}>
        <Heading>Vừa mở</Heading>
        <Pressable accessibilityRole="button" style={styles.link} onPress={() => router.navigate('/passport')}>
          <Text style={styles.linkText}>Hộ chiếu</Text><Icon name="arrow" />
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
        {rest.map((entry, i) => <MemoryTile entry={entry} index={i} rail key={entry.capsule_id} />)}
      </ScrollView>
    </>}
  </>;
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderBottomWidth: 1, borderColor: palette.rule, paddingTop: 4 },
  compact: { alignItems: 'center', paddingBottom: 13 },
  summary: { gap: 4, flex: 1, minWidth: 0 },
  name: { fontFamily: font.bold, fontSize: 16, color: palette.ink },
  meta: { fontFamily: font.body, fontSize: 13, color: palette.muted },
  due: { color: palette.primary },
  link: { flexDirection: 'row', alignItems: 'center', minHeight: 44, alignSelf: 'flex-start' },
  linkText: { fontFamily: font.bold, color: palette.primary, fontSize: 14, flexShrink: 1 },
  rail: { gap: 12 },
  railItem: { width: 142, gap: 5 },
  tile: { width: '48%', gap: 6 },
  // Padding on the parent shrinks the percentage-sized SVG on Android.
  art: { minHeight: 106, borderRadius: 16, overflow: 'hidden', backgroundColor: '#DBEDFB' },
  number: { padding: 12, fontFamily: font.title, fontSize: 18, color: palette.ink },
  largeNumber: { padding: 22 },
  tall: StyleSheet.absoluteFill,
  hero: { borderRadius: 23, overflow: 'hidden', backgroundColor: palette.soft, justifyContent: 'flex-end', minHeight: 222 },
  overlay: { padding: 18, gap: 5 },
  heroLabel: { fontFamily: font.medium, fontSize: 13, color: palette.white },
  heroTitle: { fontFamily: font.title, fontSize: 23, letterSpacing: -0.6, color: palette.white, flex: 1 },
});
