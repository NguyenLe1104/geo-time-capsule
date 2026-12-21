import { useMutation, useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRef, useState, type ComponentRef } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { APIError } from '@/data/api';
import { selectDraftPhoto } from '@/data/draft-media';
import { exportPolaroid, PhotoLibraryPermissionError, type PolaroidExport } from '@/data/polaroid';
import type { CapsuleContent } from '@/domain/capsule';
import { useCapsuleSession } from './auth';
import { Action, Copy, Field, Group, Loading, Page, Problem, Title, font, palette } from './ui';

export function PolaroidScreen({ id }: { id: string }) {
  const { api } = useCapsuleSession();
  const content = useQuery({
    queryKey: ['content', id], queryFn: () => api.content(id), refetchOnMount: 'always',
  });
  const accessDenied = content.error instanceof APIError && ['locked', 'not_found', 'unauthorized', 'account_deleted'].includes(content.error.code);
  if (!content.data || accessDenied) return <Page>
    <Title>Thẻ Polaroid</Title>
    {content.isFetching && <Loading />}
    <Problem error={content.error} />
    {content.isError && <Action label="Thử lại" onPress={() => void content.refetch()} />}
  </Page>;

  return <PolaroidEditor content={content.data} loading={content.isFetching}
    refresh={async () => { await content.refetch({ throwOnError: true }); }} />;
}

function PolaroidEditor({ content, loading, refresh }: { content: CapsuleContent; loading: boolean; refresh: () => Promise<void> }) {
  const card = useRef<ComponentRef<typeof View>>(null);
  const [showPhoto, setShowPhoto] = useState(true);
  const [showDate, setShowDate] = useState(true);
  const [placeVisible, setPlaceVisible] = useState(false);
  const [place, setPlace] = useState('');
  const [galleryPhoto, setGalleryPhoto] = useState<string>();
  const [displayedPhoto, setDisplayedPhoto] = useState<string>();
  const [failedPhoto, setFailedPhoto] = useState<string>();
  const [imageAttempt, setImageAttempt] = useState(0);
  const photo = showPhoto ? galleryPhoto ?? content.photo_url : undefined;
  const imageKey = photo && imageAttempt + ':' + photo;
  const photoReady = !photo || displayedPhoto === imageKey;
  const date = showDate && content.unlocked_at && new Date(content.unlocked_at).toLocaleDateString('vi-VN');
  const placeLabel = placeVisible ? place.trim() : '';

  const pick = useMutation({
    onMutate: (): void => { output.reset(); retry.reset(); },
    mutationFn: () => selectDraftPhoto('library', async (uri) => {
      setGalleryPhoto(uri);
      setShowPhoto(true);
    }),
  });
  const retry = useMutation({
    onMutate: (): void => { output.reset(); pick.reset(); },
    mutationFn: refresh,
    onSuccess: () => setImageAttempt((attempt) => attempt + 1),
  });
  const output = useMutation({
    onMutate: (): void => { pick.reset(); retry.reset(); },
    mutationFn: async (action: PolaroidExport) => {
      if (!card.current || !photoReady) throw new Error('Hãy đợi thẻ và ảnh tải xong.');
      await exportPolaroid(card.current, action);
    },
  });
  const busy = loading || pick.isPending || retry.isPending || output.isPending;

  return <Page>
    <Title>Xem trước thẻ</Title>
    <View ref={card} collapsable={false} style={styles.card}>
      {photo && <Image key={imageKey} source={photo} accessibilityLabel="Ảnh trên thẻ" style={styles.photo}
        contentFit="cover" cachePolicy="none"
        onDisplay={() => setDisplayedPhoto(imageKey)}
        onError={() => setFailedPhoto(imageKey)} />}
      <Text style={styles.caption} numberOfLines={3}>{content.title}</Text>
      {date && <Text style={styles.metadata}>Mở ngày {date}</Text>}
      {placeLabel ? <Text style={styles.metadata} numberOfLines={2}>{placeLabel}</Text> : null}
    </View>
    <Group>
      <Action label={galleryPhoto || content.photo_url ? 'Chọn ảnh khác' : 'Chọn ảnh'} subtle
        disabled={busy} onPress={() => pick.mutate()} />
      {galleryPhoto && content.photo_url && <Action label="Dùng ảnh trong hộp" subtle disabled={busy}
        onPress={() => { setGalleryPhoto(undefined); setShowPhoto(true); setImageAttempt((attempt) => attempt + 1); }} />}
      {(galleryPhoto || content.photo_url) && <Action label={showPhoto ? 'Ẩn ảnh' : 'Hiện ảnh'} subtle disabled={busy}
        onPress={() => { setShowPhoto(!showPhoto); setImageAttempt((attempt) => attempt + 1); }} />}
      {content.unlocked_at && <Action label={showDate ? 'Ẩn ngày mở' : 'Hiện ngày mở'} subtle
        disabled={busy} onPress={() => setShowDate(!showDate)} />}
      <Action label={placeVisible ? 'Ẩn địa điểm' : 'Thêm địa điểm'} subtle disabled={busy}
        onPress={() => setPlaceVisible(!placeVisible)} />
      {placeVisible && <Field accessibilityLabel="Tên địa điểm" placeholder="Tên địa điểm bạn muốn in trên thẻ"
        value={place} onChangeText={setPlace} maxLength={60} editable={!busy} />}
    </Group>
    {photo && imageKey === failedPhoto && <Group>
      <Copy>Ảnh chưa tải được. Bạn có thể tải lại ảnh trong hộp hoặc chọn ảnh khác.</Copy>
      {!galleryPhoto && <Action label="Tải lại ảnh" subtle disabled={busy} onPress={() => retry.mutate()} />}
    </Group>}
    <Action label="Lưu ảnh vào thư viện" disabled={busy || !photoReady} onPress={() => output.mutate('save')} />
    <Action label="Chia sẻ ảnh" subtle disabled={busy || !photoReady} onPress={() => output.mutate('share')} />
    {(busy || (photo && !photoReady && imageKey !== failedPhoto)) && <Loading />}
    {output.isSuccess && output.variables === 'save' && <Copy>Đã lưu thẻ vào thư viện ảnh.</Copy>}
    {output.error instanceof PhotoLibraryPermissionError && <Action label="Mở cài đặt ảnh" subtle
      onPress={() => void Linking.openSettings()} />}
    <Problem error={output.error ?? pick.error ?? retry.error} />
  </Page>;
}

const styles = StyleSheet.create({
  card: { padding: 16, paddingBottom: 27, minHeight: 146, backgroundColor: palette.white, gap: 8, borderWidth: 1, borderColor: palette.rule },
  photo: { aspectRatio: 1, width: '100%', backgroundColor: palette.soft },
  caption: { color: palette.ink, fontSize: 22, fontFamily: font.title, lineHeight: 29 },
  metadata: { fontFamily: font.medium, color: palette.muted, fontSize: 15, lineHeight: 20 },
});
