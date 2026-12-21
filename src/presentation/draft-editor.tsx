import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useMutation } from '@tanstack/react-query';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import * as Crypto from 'expo-crypto';
import { Image } from 'expo-image';
import { router, useFocusEffect, useIsFocused, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Platform } from 'react-native';

import { selectDraftPhoto, useDraftRecorder } from '@/data/draft-media';
import { copyDraftMedia, mediaURI, readDraft, removeDraftMedia, saveDraft, watchDrafts, withDraftOperation } from '@/data/drafts';
import { currentLocation } from '@/data/location';
import { confirmDelivery } from '@/data/outbox';
import type { Draft } from '@/domain/capsule';
import { draftTemplates, draftTemplateValues, type DraftTemplate } from '@/domain/draft-templates';
import { draftContent, draftDetails, draftRecipient, selectUnlockDate, type DraftMedia, type LocalDraft, type Submission } from '@/domain/local-draft';
import { useCapsuleSession } from './auth';
import { AudiencePicker, DraftStep, type AudienceChoice } from './draft-steps';
import { DeliveryControls } from './outbox';
import { Action, Caption, Copy, Field, Group, Heading, Loading, Page, Problem, Title } from './ui';

export function capsuleReviewText(draft: Pick<Draft, 'unlock_at' | 'center' | 'radius_m' | 'discovery_mode'>) {
  const time = new Date(draft.unlock_at).toLocaleString('vi-VN');
  const { latitude, longitude } = draft.center;
  const mode = draft.discovery_mode === 'pin' ? 'Ghim bản đồ' : 'Radar';
  return `Giờ mở ${time}\nVị trí ${latitude.toFixed(5)}, ${longitude.toFixed(5)}\nBán kính ${draft.radius_m} m · ${mode}`;
}

export function DraftEditor({ owner, username, initial, replyTo, resumed }: {
  owner: string; username: string; initial: LocalDraft; resumed: boolean; replyTo?: string }) {
  const { api } = useCapsuleSession();
  const [draft, setDraft] = useState(initial);
  const latest = useRef(initial);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [choice, setChoice] = useState<AudienceChoice | undefined>(() => {
    if (!resumed && !replyTo) return undefined;
    return initial.audience === 'recipient' && initial.username === username ? 'self' : initial.audience;
  });
  const [unsaved, setUnsaved] = useState(false);
  const [removed, setRemoved] = useState(false);
  const [localError, setLocalError] = useState<unknown>(null);
  const [review, setReview] = useState<{ submission: Submission; draft: LocalDraft; past: boolean }>();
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
    setUnsaved(false);
    setLocalError(null);
    return current;
  }

  function edit(patch: Partial<LocalDraft>) {
    try {
      update(patch);
    } catch {
      const pending = { ...latest.current, ...patch };
      latest.current = pending;
      setDraft(pending);
      setUnsaved(true);
      setLocalError(new Error('Chưa lưu được trên máy. Kiểm tra dung lượng rồi thử lưu lại trước khi rời màn hình.'));
    }
  }

  function applyTemplate(template: DraftTemplate, now: number) {
    function apply() {
      edit(draftTemplateValues(template, now, username));
      if (template === 'next-year') setChoice('self');
      setTemplatesVisible(false);
    }
    const current = latest.current;
    if (current.title.trim() || current.message.trim() || (template === 'next-year' && choice !== 'self')) {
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
  // Audio mode and seek can finish after a navigation or a change of recording.
  const preview = useRef(0);
  useFocusEffect(useCallback(() => {
    if (step !== 2 || !audioUri) return;
    return () => { preview.current++; };
  }, [audioUri, step]));
  // A notification can cover the editor without changing its step or unmounting it.
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused && step === 2 && audioUri) player.pause();
  }, [focused, step, audioUri, player]);
  const play = useMutation({ mutationFn: async () => {
    const attempt = ++preview.current;
    if (playback.playing) {
      player.pause();
      return;
    }
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    if (attempt !== preview.current) return;
    if (playback.didJustFinish || playback.currentTime >= playback.duration) await player.seekTo(0);
    if (attempt === preview.current) player.play();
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
        past: Date.parse(form.unlockAt) <= Date.now(),
        submission: {
          capsule: { ...capsule, recipient_id: recipient?.id },
          username: recipient?.username ?? username,
          invitationCode: form.audience === 'invitation' ? Crypto.randomUUID() : undefined,
        },
      };
    },
    onSuccess: setReview,
  });

  const savingMedia = photo.isPending || audio.isPending || record.isPending;
  const busy = savingMedia || play.isPending || recorder.isRecording || prepare.isPending || locate.isPending;
  function moveTo(next: 1 | 2 | 3) {
    if (busy || unsaved) return;
    if (step === 2 && audioUri) player.pause();
    setPicker(undefined);
    setReview(undefined);
    prepare.reset();
    setLocalError(null);
    setStep(next);
  }

  // A frozen delivery must be free to replace the route after the server acknowledges it.
  usePreventRemove(!removed && !draft.submission && (step !== 1 || busy || unsaved), ({ repeat }) => {
    if (latest.current.submission) return repeat();
    if (busy) return;
    if (unsaved) {
      Alert.alert('Thay đổi chưa được lưu', 'Nếu rời màn hình, thay đổi chưa lưu sẽ mất.', [
        { text: 'Ở lại', style: 'cancel' },
        { text: 'Rời màn hình', style: 'destructive', onPress: repeat },
      ]);
    } else moveTo(review ? 3 : step === 3 ? 2 : 1);
  });

  if (removed) return <Page>
    <Copy>Bản nháp này không còn trên thiết bị.</Copy>
    <Action label="Hộp đã gửi" onPress={() => router.replace('/sent-invitations')} />
  </Page>;
  const submission = draft.submission ?? review?.submission;
  if (submission) {
    const { capsule, invitationCode, username } = submission;
    const recipient = invitationCode ? (username ? 'Lời mời cho @' + username : 'Người giữ mã lời mời') : (username ? '@' + username : 'Mọi người');
    return <Page key="review">
      {draft.submission ? <Title>Lần gửi trên máy</Title> : <DraftStep number={4} title="Xem lại hộp" />}
      <Group>
        <Copy>{capsule.visibility === 'public' ? 'Công khai' : 'Riêng tư'} · {recipient}</Copy>
        <Heading>{capsule.title}</Heading>
        {photoUri && <Image source={photoUri} contentFit="contain" accessibilityLabel="Ảnh sẽ gửi"
          style={{ height: 194, borderRadius: 16 }} />}
        {capsule.message && <Copy>{capsule.message}</Copy>}
        <Copy>{capsuleReviewText(capsule)}</Copy>
        {(photoUri || audioUri) && <Copy>{[photoUri && 'Có ảnh', audioUri && 'Có audio'].filter(Boolean).join(' · ')}</Copy>}
      </Group>
      {invitationCode && <Copy>Hộp được giữ riêng cho đến khi bạn xác nhận người đã nhận lời mời.</Copy>}
      {draft.submission ? <DeliveryControls owner={owner} draft={draft} /> : review && <>
        {review.past && <Caption>Giờ hẹn đã qua trên máy này. Người ở đúng nơi có thể mở ngay khi máy chủ xác nhận.</Caption>}
        <Copy>Nếu mất mạng sau khi xác nhận, ứng dụng sẽ tự thử lại khi đang mở. Bạn có thể tạm dừng trong Bản nháp.</Copy>
        {capsule.visibility === 'public' && <Copy>Người lạ cũng có thể mở hộp. Sau khi chôn, bạn không thể sửa nội dung hay người nhận.</Copy>}
        <Action label={invitationCode ? 'Tạo lời mời' : capsule.visibility === 'public' ? 'Xác nhận chôn công khai' : 'Xác nhận chôn riêng tư'} onPress={() => {
          try {
            confirmDelivery(owner, review.draft, submission);
          } catch {
            setLocalError(new Error('Chưa lưu được lần gửi. Hãy kiểm tra lại bản nháp.'));
          }
        }} />
        <Action label="Sửa người nhận" subtle onPress={() => moveTo(1)} />
        <Action label="Sửa nội dung" subtle onPress={() => moveTo(2)} />
        <Action label="Sửa địa điểm và giờ mở" subtle onPress={() => moveTo(3)} />
      </>}
      <Problem error={localError} />
    </Page>;
  }

  const editable = !busy;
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

  function choose(next: AudienceChoice) {
    if (choice === next) return;
    setChoice(next);
    edit({ audience: next === 'self' ? 'recipient' : next, username: next === 'self' ? username : '' });
  }

  function nextStep() {
    if (!choice || unsaved || busy) return;
    try {
      if (step === 1) {
        draftRecipient(draft);
        moveTo(2);
      } else {
        draftContent(draft);
        if (missing) throw new Error('Hãy thay hoặc xóa tệp không còn trên máy.');
        moveTo(3);
      }
    } catch (error) {
      setLocalError(error);
    }
  }

  const retrySave = unsaved && <Action label="Thử lưu lại" onPress={() => edit({})} />;
  const target = draft.audience === 'public' ? 'Công khai' : draft.audience === 'invitation'
    ? 'Qua lời mời' : 'Riêng tư · @' + draft.username.trim().replace(/^@/, '');

  if (step === 1) return <Page key="audience">
    <DraftStep number={1} title="Ai có thể mở?" />
    {replyTo && draft.audience === 'recipient' && draft.username === replyTo && <Copy>Hộp đáp lại @{replyTo}</Copy>}
    <AudiencePicker choice={choice} draft={draft} choose={choose} onName={name => edit({ username: name })} />
    <Problem error={localError} />
    {retrySave}
    <Action label="Tiếp tục" disabled={!choice || unsaved} onPress={nextStep} />
  </Page>;

  if (step === 2) return <Page key="content">
    <DraftStep number={2} title="Lời nhắn của bạn" />
    <Caption>{target}</Caption>
    <Action label={templatesVisible ? 'Ẩn mẫu theo dịp' : 'Chọn mẫu theo dịp'} subtle
      disabled={busy} onPress={() => setTemplatesVisible(!templatesVisible)} />
    {templatesVisible && <Group>
      {draftTemplates.map(({ id, label }) => <Action key={id} label={label} subtle
        disabled={busy} onPress={() => applyTemplate(id, Date.now())} />)}
    </Group>}
    <Field testID="draft-title" accessibilityLabel="Tiêu đề" placeholder="Đặt tên cho hộp" value={draft.title} maxLength={100} editable={editable} onChangeText={(title) => edit({ title })} />
    <Field testID="draft-message" accessibilityLabel="Lời nhắn" placeholder="Bạn muốn nhắn điều gì?" value={draft.message} multiline maxLength={4000}
      editable={editable} onChangeText={(message) => edit({ message })} />
    <Group>
      <Heading>Ảnh và ghi âm</Heading>
      {photoUri && <Image accessibilityLabel="Ảnh trong bản nháp" source={photoUri} contentFit="contain" style={{ height: 180, borderRadius: 16 }} />}
      <Action label={draft.photo ? 'Thay ảnh từ thư viện' : 'Chọn ảnh từ thư viện'} subtle disabled={busy} onPress={() => photo.mutate('library')} />
      <Action label={draft.photo ? 'Chụp ảnh khác' : 'Chụp ảnh'} subtle disabled={busy} onPress={() => photo.mutate('camera')} />
      {draft.photo && <Action label="Xóa ảnh" destructive disabled={busy} onPress={() => removeMedia('photo')} />}
      <Action label={recorder.isRecording ? 'Dừng ghi âm' : draft.audio ? 'Ghi âm lại' : 'Ghi âm tối đa 30 giây'}
        subtle disabled={savingMedia || play.isPending || prepare.isPending} onPress={() => record.mutate()} />
      {audioUri && <Action label={playback.playing ? 'Tạm dừng audio' : 'Nghe thử audio'} subtle disabled={busy} onPress={() => play.mutate()} />}
      {draft.audio && <Action label="Xóa audio" destructive disabled={busy} onPress={() => {
        if (playback.playing) player.pause();
        removeMedia('audio');
      }} />}
      {missing && <Copy>Ảnh hoặc audio đã mất khỏi thiết bị. Chọn tệp khác hoặc xóa tệp này.</Copy>}
    </Group>
    {savingMedia && <Loading />}
    <Problem error={localError ?? photo.error ?? audio.error ?? record.error ?? play.error} />
    {retrySave}
    <Action label="Chọn nơi và giờ mở" disabled={busy || unsaved} onPress={nextStep} />
    <Action label="Sửa người nhận" subtle disabled={busy || unsaved} onPress={() => moveTo(1)} />
  </Page>;

  return <Page key="place">
    <DraftStep number={3} title="Hẹn ở đâu?" />
    <Group>
      <Heading>Thời gian mở</Heading>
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
    </Group>
    <Group>
      <Heading>Điểm hẹn</Heading>
      <Field accessibilityLabel="Bán kính mở (mét)" keyboardType="number-pad" value={draft.radius} editable={editable} onChangeText={(radius) => edit({ radius })} />
      {draft.latitude && draft.longitude && <Copy>Vị trí đã chọn {draft.latitude}, {draft.longitude}</Copy>}
      <Caption>Chọn từ 20 đến 500 m. Dùng vị trí hiện tại hoặc nhập tọa độ.</Caption>
      <Action label="Dùng vị trí hiện tại" disabled={busy} onPress={() => locate.mutate()} />
      <Action label={coordinates ? 'Ẩn tọa độ' : 'Nhập tọa độ'} subtle disabled={!editable} onPress={() => setCoordinates(!coordinates)} />
      {coordinates && <>
        <Field accessibilityLabel="Vĩ độ" placeholder="Vĩ độ" keyboardType="numbers-and-punctuation"
          value={draft.latitude} editable={editable} onChangeText={(latitude) => edit({ latitude })} />
        <Field accessibilityLabel="Kinh độ" placeholder="Kinh độ" keyboardType="numbers-and-punctuation"
          value={draft.longitude} editable={editable} onChangeText={(longitude) => edit({ longitude })} />
      </>}
    </Group>
    <Action label={draft.discovery === 'pin' ? 'Ghim bản đồ · đổi sang radar' : 'Radar · đổi sang ghim'} subtle
      disabled={!editable} onPress={() => edit({ discovery: draft.discovery === 'pin' ? 'radar' : 'pin' })} />
    <Caption>{draft.discovery === 'pin' ? 'Người tìm thấy điểm ghim trên bản đồ.' :
      'Radar chỉ hiển thị hướng và khoảng cách ước lượng.'}</Caption>
    {(prepare.isPending || locate.isPending) && <Loading />}
    <Problem error={localError ?? prepare.error ?? locate.error} />
    {retrySave}
    <Action label="Xem lại trước khi chôn" disabled={busy || unsaved} onPress={() => prepare.mutate()} />
    <Action label="Sửa nội dung" subtle disabled={busy || unsaved} onPress={() => moveTo(2)} />
  </Page>;
}
