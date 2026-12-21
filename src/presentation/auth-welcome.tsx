import Constants from 'expo-constants';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { watchPendingInvite } from '@/data/invitations';
import { accountOptions, type SignInMethod } from '@/domain/auth';
import { Brand, Cover, Icon } from './journal';
import { SupportLinks } from './support-links';
import { Action, Caption, Loading, Page, Problem, font, palette } from './ui';

const options = accountOptions(Constants.expoConfig?.extra?.account, Platform.OS);

function ProviderMark({ apple }: { apple: boolean }) {
  if (apple) return <Svg width={21} height={23} viewBox="0 0 24 24" accessible={false}>
    <Path fill="white" d="M17.1.2c.2 1.4-.5 3-1.4 4-1 1.1-2.4 1.8-3.8 1.7-.2-1.4.5-2.9 1.4-3.9.9-1 2.5-1.8 3.8-1.8ZM21.8 17.5c-.5 1.4-1.1 2.5-2 3.8-1.2 1.7-2.3 2.8-3.9 2.6-1.4-.1-2-.8-3.9-.8-1.8 0-2.4.8-3.8.8-1.5.1-2.7-1.2-3.9-2.9C1 16.2.6 10.5 2.7 7.9c1.3-1.6 3.1-2.5 5-2.5 1.7 0 3.2 1 4.3 1 1 0 3-1.2 5-1.1 1.9.1 3.5.9 4.6 2.4-4.3 2.6-3.6 8.1.2 9.8Z" />
  </Svg>;
  return <Svg width={21} height={21} viewBox="0 0 18 18" accessible={false}>
    <Path fill="#4285F4" d="M17.64 9.2c0-.63-.06-1.24-.16-1.82H9v3.49h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.91c1.7-1.57 2.69-3.88 2.69-6.65Z" />
    <Path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.15l-2.91-2.26c-.81.54-1.84.86-3.05.86-2.34 0-4.33-1.58-5.04-3.71H.95v2.33A9 9 0 0 0 9 18Z" />
    <Path fill="#FBBC05" d="M3.96 10.74A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.2.28-1.74V4.93H.95A9 9 0 0 0 0 9c0 1.45.35 2.83.95 4.07Z" />
    <Path fill="#EA4335" d="M9 3.55c1.32 0 2.51.45 3.44 1.35l2.58-2.58A8.65 8.65 0 0 0 9 0 9 9 0 0 0 .95 4.93l3.01 2.33C4.67 5.13 6.66 3.55 9 3.55Z" />
  </Svg>;
}

export function AuthWelcome({ ready, connected, busy, error, status, connect, start, closeBrowserSession }: {
  ready: boolean; connected: boolean; busy: boolean; error: unknown; status: string;
  connect: () => void; start: (method: SignInMethod) => void;
  closeBrowserSession?: () => void;
}) {
  const [invited, setInvited] = useState(false);
  useEffect(() => watchPendingInvite(setInvited), []);
  const social = options.google || options.apple;
  return <Page cover>
    <Brand name="Hộp thời gian" />
    <Cover label={invited ? 'Lời mời đang chờ' : 'Kỷ niệm của bạn'} title={invited ? 'Có người gửi bạn một chiếc hộp' : 'Hẹn nhau ở chỗ cũ'}>
      <Text style={styles.lead}>{invited ? 'Đăng nhập để xem lại lời mời trước khi nhận.' : 'Gửi một lời nhắn. Chọn nơi và ngày để người thương mở ra.'}</Text>
    </Cover>
    {!ready ? <Loading /> : !connected ? <Action label="Kết nối lại" onPress={connect} /> : <>
      {social && <View style={styles.methods}>
        {(['apple', 'google'] as const).map(provider => {
          if (!options[provider]) return null;
          const apple = provider === 'apple';
          return <Pressable key={provider} accessibilityRole="button" accessibilityState={{ disabled: busy }}
            disabled={busy} onPress={() => start(provider)} style={[styles.provider, apple && styles.apple]}>
            <ProviderMark apple={apple} />
            <Text style={[styles.account, apple && styles.light]}>Tiếp tục với {apple ? 'Apple' : 'Google'}</Text>
          </Pressable>;
        })}
        <View style={styles.or}><View style={styles.rule} /><Caption>hoặc</Caption><View style={styles.rule} /></View>
      </View>}
      <View style={styles.methods}>
        <Action label={social ? 'Đăng nhập bằng email hoặc tên tài khoản' : 'Đăng nhập'} disabled={busy} onPress={() => start('login')} />
        {options.registration && <Action label="Tạo tài khoản" subtle disabled={busy} onPress={() => start('register')} />}
        {options.recovery && <Pressable accessibilityRole="button" disabled={busy} style={styles.forgot} onPress={() => start('recover')}>
          <Text style={styles.link}>Quên mật khẩu?</Text>
        </Pressable>}
      </View>
      {busy && <Loading />}
      {!options.registration && <Caption>Đăng nhập bằng tài khoản đã được cấp.</Caption>}
    </>}
    <Problem error={error} />
    {!!status && <View style={styles.notice}><Icon name="inbox" /><Text accessibilityLiveRegion="polite" style={styles.note}>{status}</Text></View>}
    {closeBrowserSession && <Action label="Đăng xuất khỏi trình duyệt" subtle disabled={busy} onPress={closeBrowserSession} />}
    <SupportLinks compact />
  </Page>;
}

const styles = StyleSheet.create({
  lead: { color: palette.white, fontFamily: font.body, fontSize: 16, lineHeight: 24 },
  methods: { gap: 10 },
  provider: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 12,
    minHeight: 52, borderWidth: 1, borderColor: '#94A0AC', borderRadius: 14 },
  apple: { backgroundColor: '#000', borderColor: '#000' },
  light: { color: palette.white },
  account: { fontWeight: '600', color: palette.ink, fontSize: 16, flexShrink: 1 },
  forgot: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 14 },
  link: { color: palette.primary, fontSize: 15, fontFamily: font.medium },
  or: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  rule: { flex: 1, height: 1, backgroundColor: palette.rule },
  notice: { padding: 14, flexDirection: 'row', gap: 12, borderRadius: 14, backgroundColor: palette.soft },
  note: { flex: 1, color: palette.body, fontSize: 14, lineHeight: 21, fontFamily: font.body },
});
