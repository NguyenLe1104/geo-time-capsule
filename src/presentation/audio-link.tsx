import { useMutation } from '@tanstack/react-query';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useState } from 'react';

import { Action, Problem } from './ui';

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
    <Action label={status.playing ? 'Tạm dừng' : 'Nghe lời nhắn'} onPress={() => play.mutate()} disabled={play.isPending} />
    <Problem error={play.error} />
  </>;
}
