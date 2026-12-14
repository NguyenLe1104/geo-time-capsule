import * as Crypto from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import type { ComponentRef } from 'react';
import { Platform, type View } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

export type PolaroidExport = 'save' | 'share';

export class PhotoLibraryPermissionError extends Error {
  constructor() {
    super('Hãy cho phép app lưu ảnh trong Cài đặt rồi thử lại.');
  }
}

export async function exportPolaroid(card: ComponentRef<typeof View>, action: PolaroidExport) {
  if (action === 'save' && (Platform.OS === 'ios' || (Platform.OS === 'android' && Platform.Version < 30))) {
    const permission = await requestPermissionsAsync(true, []);
    if (!permission.granted) throw new PhotoLibraryPermissionError();
  }
  if (action === 'share' && !await isAvailableAsync()) {
    throw new Error('Thiết bị chưa có ứng dụng nhận ảnh để chia sẻ.');
  }
  const uri = await captureRef(card, { format: 'jpg', quality: 0.95, result: 'tmpfile' });
  const photo = new File(Paths.cache, 'Polaroid-' + Crypto.randomUUID() + '.jpg');
  let shared = false;
  try {
    await new File(uri).copy(photo);
    if (action === 'save') {
      await Asset.create(photo.uri);
    } else {
      await shareAsync(photo.uri, { mimeType: 'image/jpeg', UTI: 'public.jpeg', dialogTitle: 'Chia sẻ thẻ Polaroid' });
      shared = true;
    }
  } finally {
    releaseCapture(uri);
    if (!shared && photo.exists) photo.delete();
  }
}
