import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { openSupportPage } from '@/data/support';
import { Action, Group, Problem, font, palette } from './ui';

const links = [
  ['/privacy', 'Quyền riêng tư'], ['/support', 'Trợ giúp'], ['/delete-account', 'Xóa tài khoản'],
] as const;

export function SupportLinks({ compact = false }: { compact?: boolean }) {
  const [error, setError] = useState<Error>();
  async function open(path: Parameters<typeof openSupportPage>[0]) {
    setError(undefined);
    try {
      await openSupportPage(path);
    } catch {
      setError(new Error('Không mở được trang này. Hãy kiểm tra trình duyệt rồi thử lại.'));
    }
  }
  if (compact) return <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', borderTopWidth: 1, borderColor: palette.rule }}>
    {links.map(([path, label]) => <Pressable key={path} accessibilityRole="link" onPress={() => void open(path)}
      style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
      <Text style={{ fontSize: 13, color: palette.muted, fontFamily: font.medium }}>{label}</Text>
    </Pressable>)}
    <Problem error={error} />
  </View>;
  return <Group>
    <Action label="Chính sách riêng tư" subtle onPress={() => void open('/privacy')} />
    <Action label="Trợ giúp và liên hệ" subtle onPress={() => void open('/support')} />
    <Action label="Hướng dẫn xóa tài khoản" subtle onPress={() => void open('/delete-account')} />
    <Problem error={error} />
  </Group>;
}
