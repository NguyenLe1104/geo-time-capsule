import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import * as Crypto from 'expo-crypto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';

import { APIError } from '@/data/api';
import { currentLocation } from '@/data/location';
import { formatLocalDate, parseLocalDate, type Draft, type Point } from '@/domain/capsule';
import { useCapsuleSession } from '@/presentation/auth';
import { Action, Copy, Field, Group, Page, Problem, Title } from '@/presentation/ui';

export default function Create() {
  const { api } = useCapsuleSession();
  const query = useQueryClient();
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [date, setDate] = useState(() => formatLocalDate(new Date(Date.now() + 180_000)));
  const [radius, setRadius] = useState('100');
  const [point, setPoint] = useState<Point | null>(null);
  const [privateBox, setPrivateBox] = useState(false);
  const [username, setUsername] = useState('');
  const [radar, setRadar] = useState(false);
  const [photo, setPhoto] = useState<string>();
  const [audio, setAudio] = useState<string>();
  const [frozen, setFrozen] = useState<Draft>();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY, (status) => {
    if (status.isFinished && status.url) {
      setAudio(status.url);
      void setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
    }
  });
  const recorderState = useAudioRecorderState(recorder);

  const locate = useMutation({ mutationFn: currentLocation, onSuccess: (location) => setPoint(location.point) });
  const camera = useMutation({
    mutationFn: async () => {
      if (!(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('Hãy cấp quyền camera.');
      const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], exif: false });
      const asset = result.assets?.[0];
      if (!asset) return;
      const manipulator = ImageManipulator.manipulate(asset.uri);
      try {
        if (asset.width > 1600) manipulator.resize({ width: 1600 });
        const image = await manipulator.renderAsync();
        try {
          const result = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
          setPhoto(result.uri);
        } finally { image.release(); }
      } finally { manipulator.release(); }
    },
  });

  const recording = useMutation({
    mutationFn: async () => {
      if (recorderState.isRecording) {
        await recorder.stop();
        if (recorder.uri) setAudio(recorder.uri);
        await setAudioModeAsync({ allowsRecording: false });
        return;
      }
      if (!(await AudioModule.requestRecordingPermissionsAsync()).granted) throw new Error('Hãy cấp quyền micrô.');
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      setAudio(undefined);
      recorder.record({ forDuration: 30 });
    },
  });

  const publish = useMutation({
    mutationFn: async () => {
      let draft = frozen;
      if (!draft) {
        const at = parseLocalDate(date);
        const meters = Number(radius);
        if (!point || !at || !title.trim() || (!message.trim() && !photo && !audio) ||
            !Number.isInteger(meters) || meters < 20 || meters > 500) {
          throw new Error('Nhập tiêu đề, nội dung, giờ mở, vị trí và bán kính từ 20 đến 500 m.');
        }
        const recipient = privateBox ? await api.recipient(username.trim().toLowerCase()) : undefined;
        draft = {
          id: Crypto.randomUUID(), title, message, center: point,
          visibility: privateBox ? 'private' : 'public', recipient_id: recipient?.id,
          discovery_mode: radar ? 'radar' : 'pin', radius_m: meters, unlock_at: at.toISOString(),
        };
        setFrozen(draft);
      }
      await api.create(draft);
      try {
        if (photo) await api.upload(draft.id, 'photo', photo);
        if (audio) await api.upload(draft.id, 'audio', audio);
      } catch (error) {
        // A previous publish may have committed even if the network lost its response.
        if (!(error instanceof APIError) || error.code !== 'conflict') throw error;
      }
      await api.publish(draft.id);
    },
    onSuccess: () => {
      void query.invalidateQueries({ queryKey: ['nearby'] });
      router.replace('/');
    },
  });

  const editable = !frozen && !publish.isPending;
  const recordingBusy = recording.isPending || recorderState.isRecording;
  return <Page>
    <Title>Chôn một kỷ niệm</Title>
    <Field accessibilityLabel="Tiêu đề" placeholder="Tiêu đề" value={title} maxLength={100} onChangeText={setTitle} editable={editable} />
    <Field accessibilityLabel="Lời nhắn" placeholder="Lời nhắn" value={message} onChangeText={setMessage} multiline maxLength={4000} editable={editable} />
    <Group>
      <Copy>Giờ mở theo giờ địa phương</Copy>
      <Field accessibilityLabel="Giờ mở" placeholder="YYYY-MM-DD HH:mm" value={date} onChangeText={setDate} editable={editable} />
      <Copy>Bán kính mở (mét)</Copy>
      <Field accessibilityLabel="Bán kính" keyboardType="number-pad" value={radius} onChangeText={setRadius} editable={editable} />
      <Action label={point ? 'Đã lấy vị trí · lấy lại' : 'Dùng vị trí hiện tại'} onPress={() => locate.mutate()} disabled={!editable || locate.isPending} />
    </Group>
    <Action label={privateBox ? 'Riêng tư · đổi sang công khai' : 'Công khai · đổi sang riêng tư'} subtle onPress={() => setPrivateBox(!privateBox)} disabled={!editable} />
    {privateBox && <Field accessibilityLabel="Tên người nhận" placeholder="Tên người dùng người nhận" autoCapitalize="none" value={username} onChangeText={setUsername} editable={editable} />}
    <Action label={radar ? 'Radar · đổi sang ghim' : 'Ghim · đổi sang radar'} subtle onPress={() => setRadar(!radar)} disabled={!editable} />
    <Action label={photo ? 'Chụp ảnh khác' : 'Chụp ảnh'} subtle onPress={() => camera.mutate()} disabled={!editable || camera.isPending || recordingBusy} />
    <Action label={recorderState.isRecording ? 'Dừng ghi âm' : audio ? 'Ghi âm lại' : 'Ghi âm tối đa 30 giây'} subtle onPress={() => recording.mutate()} disabled={!editable || recording.isPending} />
    {frozen && publish.isError && <Copy>Giữ nguyên bản chôn hiện tại để thử lại khi mạng ổn định.</Copy>}
    <Action label={publish.isPending ? 'Đang chôn hộp…' : frozen ? 'Thử lại' : 'Chôn hộp'} onPress={() => publish.mutate()} disabled={publish.isPending || recordingBusy || camera.isPending} />
    <Problem error={publish.error ?? locate.error ?? camera.error ?? recording.error} />
  </Page>;
}
