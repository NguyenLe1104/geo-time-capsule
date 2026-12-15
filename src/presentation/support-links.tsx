import { useState } from 'react';

import { openSupportPage } from '@/data/support';
import { Action, Group, Problem } from './ui';

export function SupportLinks() {
  const [error, setError] = useState<Error>();
  async function open(path: Parameters<typeof openSupportPage>[0]) {
    setError(undefined);
    try {
      await openSupportPage(path);
    } catch {
      setError(new Error('Không mở được trang này. Hãy kiểm tra trình duyệt rồi thử lại.'));
    }
  }
  return <Group>
    <Action label="Chính sách riêng tư" subtle onPress={() => void open('/privacy')} />
    <Action label="Trợ giúp và liên hệ" subtle onPress={() => void open('/support')} />
    <Action label="Hướng dẫn xóa tài khoản" subtle onPress={() => void open('/delete-account')} />
    <Problem error={error} />
  </Group>;
}
