import { useMutation } from '@tanstack/react-query';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Linking } from 'react-native';

import { parseInviteCode } from '@/domain/invitation';
import { Action, Caption, Group, Problem } from './ui';

export function InviteScanner({ onRead }: { onRead: (code: string) => void }) {
  const [permission, request] = useCameraPermissions();
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<Error>();
  const accepted = useRef(false);
  useFocusEffect(useCallback(() => () => { accepted.current = true; setScanning(false); }, []));
  const start = useMutation({
    mutationFn: async () => {
      accepted.current = false;
      setError(undefined);
      if (!(permission?.granted || (await request()).granted)) throw new Error('Cần quyền camera để quét. Bạn vẫn có thể dán mã bên dưới.');
      if (!accepted.current) setScanning(true);
    },
  });

  return <Group>
    {scanning && <>
      <CameraView style={{ width: '100%', aspectRatio: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onMountError={() => { setError(new Error('Camera chưa sẵn sàng. Hãy dán mã bên dưới.')); setScanning(false); }}
        onBarcodeScanned={({ data }) => {
          if (accepted.current) return;
          const code = parseInviteCode(data);
          accepted.current = true;
          setScanning(false);
          if (!code) { setError(new Error('Mã này không phải lời mời hợp lệ. Hãy quét lại.')); return; }
          setError(undefined);
          onRead(code);
        }} />
      <Caption>Đưa mã QR vào khung. Kiểm tra mã rồi chọn Nhận lời mời.</Caption>
    </>}
    <Action label={scanning ? 'Dừng quét' : 'Quét mã QR'} subtle disabled={start.isPending} onPress={() => {
      if (scanning) { accepted.current = true; setScanning(false); setError(undefined); }
      else start.mutate();
    }} />
    <Problem error={start.error ?? error} />
    {start.isError && permission?.canAskAgain === false &&
      <Action label="Mở cài đặt camera" subtle onPress={() => void Linking.openSettings()} />}
  </Group>;
}
