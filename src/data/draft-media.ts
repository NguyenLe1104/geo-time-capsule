import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useRef } from 'react';

export async function selectDraftPhoto(source: 'camera' | 'library', save: (uri: string) => Promise<void>) {
  if (source === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
    throw new Error('Hãy cấp quyền camera.');
  }
  const pick = source === 'camera' ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
  let result: ImagePicker.ImagePickerResult;
  try {
    result = await pick({ mediaTypes: ['images'], exif: false });
  } catch {
    throw new Error(source === 'camera'
      ? 'Không thể mở camera. Hãy chọn ảnh từ thư viện.'
      : 'Không thể mở thư viện ảnh. Hãy thử lại.');
  }
  const asset = result.assets?.[0];
  if (!asset) return;
  const manipulator = ImageManipulator.manipulate(asset.uri);
  try {
    if (asset.width > 1600) manipulator.resize({ width: 1600 });
    const image = await manipulator.renderAsync();
    try {
      const file = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
      await save(file.uri);
    } finally {
      image.release();
    }
  } finally {
    manipulator.release();
  }
}

export function useDraftRecorder(save: (uri: string) => void) {
  const last = useRef<string | null>(null);
  function finish(uri: string | null) {
    if (uri && uri !== last.current) {
      last.current = uri;
      save(uri);
    }
  }
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY, (status) => {
    if (status.isFinished) {
      finish(status.url ?? null);
      void setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
    }
  });
  const { isRecording } = useAudioRecorderState(recorder);

  async function toggle() {
    if (recorder.isRecording) {
      await recorder.stop();
      finish(recorder.uri);
      await setAudioModeAsync({ allowsRecording: false });
      return;
    }
    if (!(await AudioModule.requestRecordingPermissionsAsync()).granted) throw new Error('Hãy cấp quyền micrô.');
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record({ forDuration: 30 });
    } catch {
      await setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
      throw new Error('Không thể bắt đầu ghi âm. Hãy kiểm tra quyền micrô và thử lại.');
    }
  }
  return { isRecording, toggle };
}
