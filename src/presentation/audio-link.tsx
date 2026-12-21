import { useMutation } from '@tanstack/react-query';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Icon } from './journal';
import { font, palette, Problem } from './ui';

function AudioControl({ playing, seconds, duration, onPress, busy }: {
  playing: boolean; seconds: number; duration: number; onPress: () => void; busy: boolean;
}) {
  const label = playing ? 'Tạm dừng' : 'Nghe lời nhắn';
  const progress = duration > 0 ? Math.min(1, Math.max(0, seconds / duration)) : 0;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: busy, busy }}
    disabled={busy} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12,
      backgroundColor: palette.soft, borderRadius: 18, padding: 12 }}>
    <View style={{ borderRadius: 23, backgroundColor: palette.primary, padding: 10 }}>
      <Icon name={playing ? 'pause' : 'play'} color={palette.white} />
    </View>
    <View style={{ flex: 1, gap: 7 }}>
      <Text style={{ fontFamily: font.bold, color: palette.primary }}>{busy ? 'Đang tải…' : label}</Text>
      <View style={{ height: 4, backgroundColor: '#C5DDEE', borderRadius: 2 }}>
        <View style={{ width: `${progress * 100}%`, height: 4, backgroundColor: palette.primary, borderRadius: 2 }} />
      </View>
    </View>
    {duration > 0 && <Text style={{ fontFamily: font.medium, color: palette.primary }}>{Math.floor(seconds)} / {Math.ceil(duration)} s</Text>}
  </Pressable>;
}

export function AudioLink({ refresh }: { refresh: () => Promise<string> }) {
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const [loadedAt, setLoadedAt] = useState<number>();
  const play = useMutation({
    mutationFn: async () => {
      if (status.playing) { player.pause(); return; }
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (!loadedAt || status.didJustFinish || Date.now() - loadedAt >= 45_000) {
        player.replace(await refresh());
        setLoadedAt(Date.now());
      }
      player.play();
    },
    onError: () => setLoadedAt(undefined),
  });
  return <>
    <AudioControl playing={status.playing} seconds={status.currentTime} duration={status.duration}
      onPress={() => play.mutate()} busy={play.isPending} />
    <Problem error={play.error} />
  </>;
}
