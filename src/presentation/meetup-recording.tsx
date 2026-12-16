import { useMutation } from '@tanstack/react-query';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { File } from 'expo-file-system';
import { useEffect } from 'react';

import { useDraftRecorder } from '@/data/draft-media';
import { Action, Caption, Problem } from './ui';

export function MeetupRecording({ uri, change, busy, disabled }: {
  uri?: string; change: (uri?: string) => void; busy: (recording: boolean) => void; disabled: boolean;
}) {
  const recorder = useDraftRecorder(change);
  const player = useAudioPlayer(uri ?? null);
  const playback = useAudioPlayerStatus(player);
  const action = useMutation({
    mutationFn: async (mode: 'record' | 'play' | 'remove') => {
      if (playback.playing) player.pause();
      if (mode === 'remove') change();
      if (mode === 'record') await recorder.toggle();
      if (mode === 'play' && !playback.playing) {
        await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
        if (playback.didJustFinish) await player.seekTo(0);
        player.play();
      }
    },
  });
  useEffect(() => {
    busy(recorder.isRecording || action.isPending);
  }, [busy, recorder.isRecording, action.isPending]);
  useEffect(() => () => {
    if (!uri) return;
    try {
      const recording = new File(uri);
      if (recording.exists) recording.delete();
    } catch {
      // Recorder files are temporary and may already have been evicted.
    }
  }, [uri]);
  return <>
    <Caption>Có thể kèm bản ghi âm tối đa 30 giây. Hãy niêm phong trước khi rời màn hình.</Caption>
    <Action label={recorder.isRecording ? 'Dừng ghi âm' : uri ? 'Ghi âm lại' : 'Ghi âm lời hẹn'} subtle
      disabled={disabled || action.isPending} onPress={() => action.mutate('record')} />
    {uri && !recorder.isRecording && <>
      <Action label={playback.playing ? 'Tạm dừng' : 'Nghe thử'} subtle
        disabled={disabled || action.isPending} onPress={() => action.mutate('play')} />
      <Action label="Bỏ bản ghi âm" subtle disabled={disabled || action.isPending} onPress={() => action.mutate('remove')} />
    </>}
    <Problem error={action.error} />
  </>;
}
