import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useMutation } from '@tanstack/react-query';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import * as Crypto from 'expo-crypto';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Alert, Platform } from 'react-native';

import { selectDraftPhoto, useDraftRecorder } from '@/data/draft-media';
import { copyDraftMedia, mediaURI, readDraft, removeDraftMedia, saveDraft, watchDrafts, withDraftOperation } from '@/data/drafts';
import { currentLocation } from '@/data/location';
import { confirmDelivery } from '@/data/outbox';
import type { Draft } from '@/domain/capsule';
import { draftTemplates, draftTemplateValues, type DraftTemplate } from '@/domain/draft-templates';
import { draftDetails, selectUnlockDate, type DraftMedia, type LocalDraft, type Submission } from '@/domain/local-draft';
import { useCapsuleSession } from './auth';
import { DeliveryControls } from './outbox';
import { Action, Copy, Field, Group, Loading, Page, Problem, Title } from './ui';

export function capsuleReviewText(draft: Pick<Draft, 'unlock_at' | 'center' | 'radius_m' | 'discovery_mode'>) {
  const time = new Date(draft.unlock_at).toLocaleString('vi-VN');
  const { latitude, longitude } = draft.center;
  const mode = draft.discovery_mode === 'pin' ? 'Ghim bản đồ' : 'Radar';
  return `Giờ mở ${time}\nVị trí ${latitude.toFixed(5)}, ${longitude.toFixed(5)}\nBán kính ${draft.radius_m} m · ${mode}`;
}

export function DraftEditor({ owner, username, initial, replyTo }: { owner: string; username: string; initial: LocalDraft; replyTo?: string }) {
  const { api } = useCapsuleSession();
  const [draft, setDraft] = useState(initial);
  const latest = useRef(initial);
  const [removed, setRemoved] = useState(false);
  const [localError, setLocalError] = useState<unknown>(null);
  const [review, setReview] = useState<{ submission: Submission; draft: LocalDraft }>();
  const [templatesVisible, setTemplatesVisible] = useState(false);
  const [coordinates, setCoordinates] = useState(false);
  const [picker, setPicker] = useState<'date' | 'time'>();

  useFocusEffect(useCallback(() => {
    const refresh = () => {
      const current = readDraft(owner, initial.id);
      if (current?.submission) {
        latest.current = current;
        setDraft(current);
        setLocalError(null);
      } else if (latest.current.submission) setRemoved(true);
    };
    refresh();
    return watchDrafts(owner, (id, sent) => {
      if (id !== initial.id) return;
      if (sent) router.replace({ pathname: '/sent-invitations', params: { view: sent === 'invited' ? 'invites' : 'sent' } });
      else refresh();
    });
  }, [initial.id, owner]));

  function update(patch: Partial<LocalDraft>) {
    if (latest.current.submission) throw new Error('Hộp đã được xác nhận.');
    const current = saveDraft(owner, { ...latest.current, ...patch });
    latest.current = current;
    setDraft(current);
    setLocalError(null);
    return current;
  }

  function edit(patch: Partial<LocalDraft>) {
    try {
      update(patch);
    } catch {
      setLocalError(new Error('Không lưu được bản nháp trên thiết bị.'));
    }
  }

  function applyTemplate(template: DraftTemplate, now: number) {
    function apply() {
      edit(draftTemplateValues(template, now, username));
      setTemplatesVisible(false);
    }
    const current = latest.current;
    if (current.title.trim() || current.message.trim() || (template === 'next-year' && current.audience !== 'public')) {
      const recipientChange = template === 'next-year' ? ' Người nhận sẽ là tài khoản của bạn.' : '';
      Alert.alert('Dùng nội dung từ mẫu?', 'Mẫu thay tiêu đề, lời nhắn và ngày giờ mở.' + recipientChange, [
        { text: 'Giữ nội dung', style: 'cancel' },
        { text: 'Dùng mẫu', onPress: apply },
      ]);
    } else {
      apply();
    }
  }

  const locate = useMutation({ mutationFn: currentLocation, onSuccess: ({ point }) => {
    edit({ latitude: String(point.latitude), longitude: String(point.longitude) });
  } });
  const photoUri = draft.photo && mediaURI(owner, draft.id, draft.photo);
  const audioUri = draft.audio && mediaURI(owner, draft.id, draft.audio);
  const player = useAudioPlayer(audioUri ?? null);
  const playback = useAudioPlayerStatus(player);

  async function attach(kind: DraftMedia, uri: string) {
    const name = await copyDraftMedia(owner, initial.id, kind, uri);
    const previous = latest.current[kind];
    try {
      update({ [kind]: name });
    } catch (error) {
      removeDraftMedia(owner, initial.id, name);
      throw error;
    }
    removeDraftMedia(owner, initial.id, previous);
  }

  const photo = useMutation({
    mutationFn: (source: 'camera' | 'library') => withDraftOperation(owner, initial.id, () => selectDraftPhoto(source, (uri) => attach('photo', uri))),
  });
  const audio = useMutation({ mutationFn: (uri: string) => withDraftOperation(owner, initial.id, () => attach('audio', uri)) });
  const recorder = useDraftRecorder(audio.mutate);
  const record = useMutation({ mutationFn: async () => {
    if (playback.playing) player.pause();
    await recorder.toggle();
  } });
  const play = useMutation({ mutationFn: async () => {
    if (playback.playing) {
      player.pause();
      return;
    }
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    if (playback.didJustFinish || playback.currentTime >= playback.duration) await player.seekTo(0);
    player.play();
  } });

  const prepare = useMutation({
    mutationFn: async () => {
      const form = latest.current;
      const { capsule, username } = draftDetails(form);
      if ((form.photo && !photoUri) || (form.audio && !audioUri)) {
        throw new Error('Ảnh hoặc audio của bản nháp không còn. Hãy chọn tệp khác hoặc xóa tệp khỏi bản nháp.');
      }
      const recipient = form.audience === 'recipient' ? await api.recipient(username) : undefined;
      if (latest.current !== form) throw new Error('Bản nháp đã thay đổi. Hãy xem lại.');
      return {
        draft: form,
        submission: {
          capsule: { ...capsule, recipient_id: recipient?.id },
          username: recipient?.username ?? username,
          invitationCode: form.audience === 'invitation' ? Crypto.randomUUID() : undefined,
        },
      };
    },
    onSuccess: setReview,
  });

  if (removed) return <Page>
    <Copy>Bản nháp này không còn trên thiết bị.</Copy>
    <Action label="Hộp đã gửi" onPress={() => router.replace('/sent-invitations')} />
  </Page>;
  const submission = draft.submission ?? review?.submission;
  if (submission) {
    const { capsule, invitationCode, username } = submission;
    const recipient = invitationCode ? (username ? 'Lời mời cho @' + username : 'Người giữ mã lời mời') : (username ? '@' + username : 'Mọi người');
    return <Page>
      <Title>Xem lại hộp</Title>
      <Group>
        <Copy>{capsule.title}</Copy>
        {capsule.message && <Copy>{capsule.message}</Copy>}
        <Copy>{capsule.visibility === 'public' ? 'Công khai' : 'Riêng tư'} · {recipient}</Copy>
        <Copy>{capsuleReviewText(capsule)}</Copy>
        {(photoUri || audioUri) && <Copy>{[photoUri && 'Có ảnh', audioUri && 'Có audio'].filter(Boolean).join(' · ')}</Copy>}
      </Group>
      {invitationCode && <Copy>Hộp được giữ riêng cho đến khi bạn xác nhận người đã nhận lời mời.</Copy>}
      {draft.submission ? <DeliveryControls owner={owner} draft={draft} /> : review && <>
        <Copy>Nếu mất mạng sau khi xác nhận, ứng dụng sẽ tự thử lại khi đang mở. Bạn có thể tạm dừng trong Bản nháp.</Copy>
        <Action label={invitationCode ? 'Tạo lời mời' : 'Xác nhận chôn hộp'} onPress={() => {
          try {
            confirmDelivery(owner, review.draft, submission);
          } catch {
            setLocalError(new Error('Chưa lưu được lần gửi. Hãy kiểm tra lại bản nháp.'));
          }
        }} />
        <Action label="Tiếp tục chỉnh sửa" subtle onPress={() => setReview(undefined)} />
      </>}
      <Problem error={localError} />
    </Page>;
  }

  const savingMedia = photo.isPending || audio.isPending || record.isPending;
  const busy = savingMedia || recorder.isRecording || prepare.isPending || locate.isPending;
  const editable = !prepare.isPending;
  const missing = (draft.photo && !photoUri) || (draft.audio && !audioUri);
  const date = new Date(draft.unlockAt);
  function removeMedia(kind: DraftMedia) {
    const name = latest.current[kind];
    try {
      update({ [kind]: undefined });
      removeDraftMedia(owner, initial.id, name);
    } catch {
      setLocalError(new Error('Không lưu được thay đổi của bản nháp.'));
    }
  }

  return <Page>
    <Title>Chôn một kỷ niệm</Title>
    {replyTo && draft.audience === 'recipient' && draft.username === replyTo && <Copy>Hộp đáp lại @{replyTo}</Copy>}
    <Action label={templatesVisible ? 'Ẩn mẫu theo dịp' : 'Chọn mẫu theo dịp'} subtle
      disabled={busy} onPress={() => setTemplatesVisible(!templatesVisible)} />
    {templatesVisible && <Group>
      {draftTemplates.map(({ id, label }) => <Action key={id} label={label} subtle
        disabled={busy} onPress={() => applyTemplate(id, Date.now())} />)}
    </Group>}
    <Field accessibilityLabel="Tiêu đề" placeholder="Tiêu đề" value={draft.title} maxLength={100} editable={editable} onChangeText={(title) => edit({ title })} />
    <Field accessibilityLabel="Lời nhắn" placeholder="Lời nhắn" value={draft.message} multiline maxLength={4000}
      editable={editable} onChangeText={(message) => edit({ message })} />
    <Group>
      <Action label={`Ngày mở ${date.toLocaleDateString('vi-VN')}`} subtle disabled={!editable} onPress={() => setPicker('date')} />
      <Action label={`Giờ mở ${date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`}
        subtle disabled={!editable} onPress={() => setPicker('time')} />
      {picker && <>
        <DateTimePicker key={picker} mode={picker} value={date}
          presentation={Platform.OS === 'android' ? 'dialog' : 'inline'} is24Hour
          onValueChange={(_, value) => {
            edit({ unlockAt: selectUnlockDate(latest.current.unlockAt, value, picker) });
            if (Platform.OS === 'android') setPicker(undefined);
          }}
          onDismiss={() => setPicker(undefined)} />
        {Platform.OS === 'ios' && <Action label="Xong" subtle onPress={() => setPicker(undefined)} />}
      </>}
      <Copy>Bán kính mở (mét)</Copy>
      <Field accessibilityLabel="Bán kính" keyboardType="number-pad" value={draft.radius} editable={editable} onChangeText={(radius) => edit({ radius })} />
      {draft.latitude && draft.longitude && <Copy>Vị trí đã chọn {draft.latitude}, {draft.longitude}</Copy>}
      <Action label="Dùng vị trí hiện tại" disabled={busy} onPress={() => locate.mutate()} />
      <Action label={coordinates ? 'Ẩn tọa độ' : 'Nhập tọa độ'} subtle disabled={!editable} onPress={() => setCoordinates(!coordinates)} />
      {coordinates && <>
        <Field accessibilityLabel="Vĩ độ" placeholder="Vĩ độ" keyboardType="numbers-and-punctuation"
          value={draft.latitude} editable={editable} onChangeText={(latitude) => edit({ latitude })} />
        <Field accessibilityLabel="Kinh độ" placeholder="Kinh độ" keyboardType="numbers-and-punctuation"
          value={draft.longitude} editable={editable} onChangeText={(longitude) => edit({ longitude })} />
      </>}
    </Group>
    <Group>
      <Copy>Ai nhận được hộp?</Copy>
      <Action label="Công khai" subtle={draft.audience !== 'public'} disabled={!editable} onPress={() => edit({ audience: 'public' })} />
      <Action label="Riêng tư theo tên người dùng" subtle={draft.audience !== 'recipient'} disabled={!editable} onPress={() => edit({ audience: 'recipient' })} />
      <Action label="Riêng tư qua lời mời" subtle={draft.audience !== 'invitation'} disabled={!editable} onPress={() => edit({ audience: 'invitation' })} />
      {draft.audience !== 'public' && <Field accessibilityLabel="Tên người nhận" value={draft.username}
        placeholder={draft.audience === 'invitation' ? 'Tên người nhận nếu đã biết' : 'Tên người dùng người nhận'}
        autoCapitalize="none" autoCorrect={false} editable={editable} onChangeText={(username) => edit({ username })} />}
    </Group>
    <Action label={draft.discovery === 'pin' ? 'Ghim bản đồ · đổi sang radar' : 'Radar · đổi sang ghim'} subtle
      disabled={!editable} onPress={() => edit({ discovery: draft.discovery === 'pin' ? 'radar' : 'pin' })} />
    <Group>
      {photoUri && <Image accessibilityLabel="Ảnh trong bản nháp" source={photoUri} contentFit="contain" style={{ height: 180, borderRadius: 12 }} />}
      <Action label={draft.photo ? 'Thay ảnh từ thư viện' : 'Chọn ảnh từ thư viện'} subtle disabled={busy} onPress={() => photo.mutate('library')} />
      <Action label={draft.photo ? 'Chụp ảnh khác' : 'Chụp ảnh'} subtle disabled={busy} onPress={() => photo.mutate('camera')} />
      {draft.photo && <Action label="Xóa ảnh" subtle disabled={busy} onPress={() => removeMedia('photo')} />}
      <Action label={recorder.isRecording ? 'Dừng ghi âm' : draft.audio ? 'Ghi âm lại' : 'Ghi âm tối đa 30 giây'}
        subtle disabled={savingMedia || prepare.isPending} onPress={() => record.mutate()} />
      {audioUri && <Action label={playback.playing ? 'Tạm dừng audio' : 'Nghe thử audio'} subtle disabled={busy || play.isPending} onPress={() => play.mutate()} />}
      {draft.audio && <Action label="Xóa audio" subtle disabled={busy} onPress={() => {
        if (playback.playing) player.pause();
        removeMedia('audio');
      }} />}
      {missing && <Copy>Ảnh hoặc audio đã mất khỏi thiết bị. Chọn tệp khác hoặc xóa tệp này.</Copy>}
    </Group>
    <Action label="Xem lại trước khi chôn" disabled={busy} onPress={() => prepare.mutate()} />
    {(savingMedia || prepare.isPending || locate.isPending) && <Loading />}
    <Problem error={localError ?? prepare.error ?? locate.error ?? photo.error ?? audio.error ?? record.error ?? play.error} />
  </Page>;
}
