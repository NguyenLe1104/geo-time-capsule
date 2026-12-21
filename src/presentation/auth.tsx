import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { Alert, AppState, Platform, Text } from 'react-native';

import { env } from '@/core/config/env';
import { resumeAccountDeletions } from '@/data/account-deletion';
import { createAPI, type CapsuleAPI } from '@/data/api';
import { hasQueuedDrafts } from '@/data/drafts';
import { setAlerts } from '@/data/nearby-alerts';
import { releaseNotificationDevice } from '@/data/push';
import { acceptSession, accessToken, clearSession, currentIDToken } from '@/data/session';
import { Brand, Cover } from './journal';
import { SupportLinks } from './support-links';
import { Action, Caption, Copy, Heading, Loading, Page, Problem, Title, font, palette } from './ui';

const context = createContext<{ api: CapsuleAPI; signOut: () => Promise<void>; outboxSignal: AbortSignal } | null>(null);
const redirectUri = 'com.geotimecapsule.app://oauthredirect';

WebBrowser.maybeCompleteAuthSession();

export function AuthGate({ children }: PropsWithChildren) {
  if (Platform.OS === 'web') {
    return <Page><Title>Hộp thời gian</Title><Copy>Mở development build trên iOS hoặc Android để sử dụng vị trí và đăng nhập.</Copy></Page>;
  }
  return <NativeAuthGate>{children}</NativeAuthGate>;
}

function NativeAuthGate({ children }: PropsWithChildren) {
  const [discovery, setDiscovery] = useState<AuthSession.DiscoveryDocument | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [ready, setReady] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    let reconnect: ReturnType<typeof setTimeout> | undefined;
    let waiting = false;
    let failures = 0;
    const restore = async () => {
      waiting = false;
      clearTimeout(reconnect);
      try {
        const config = await AuthSession.fetchDiscoveryAsync(env.EXPO_PUBLIC_OIDC_ISSUER);
        const token = await accessToken(config);
        if (active) {
          setDiscovery(config);
          setAuthorized(Boolean(token));
          setError(null);
        }
      } catch {
        if (!active) return;
        setError(new Error('Không thể kết nối máy chủ đăng nhập. Hãy kiểm tra mạng và thử lại.'));
        if (hasQueuedDrafts()) {
          waiting = true;
          const delay = [5_000, 15_000, 60_000][failures++];
          if (delay) reconnect = setTimeout(() => {
            if (AppState.currentState === 'active') void restore();
          }, delay);
        }
      } finally {
        if (active) setReady(true);
      }
    };
    void restore();
    const subscription = AppState.addEventListener('change', (state) => {
      if (waiting && state === 'active') void restore();
    });
    return () => { active = false; clearTimeout(reconnect); subscription.remove(); };
  }, [attempt]);

  const api = useMemo(() => authorized && discovery ? createAPI(discovery) : null, [authorized, discovery]);
  const outbox = useMemo(() => api && new AbortController(), [api]);

  async function signIn() {
    if (!discovery) return;
    setBusy(true);
    setError(null);
    try {
      const request = new AuthSession.AuthRequest({
        clientId: env.EXPO_PUBLIC_OIDC_CLIENT_ID, redirectUri,
        responseType: AuthSession.ResponseType.Code, scopes: ['openid', 'profile'], usePKCE: true,
      });
      const result = await request.promptAsync(discovery);
      if (result.type !== 'success') return;
      if (!request.codeVerifier) throw new Error('Thiếu mã xác minh đăng nhập.');
      const token = await AuthSession.exchangeCodeAsync({
        clientId: env.EXPO_PUBLIC_OIDC_CLIENT_ID, code: result.params.code, redirectUri,
        extraParams: { code_verifier: request.codeVerifier },
      }, discovery);
      await acceptSession(token);
      setAuthorized(true);
    } catch {
      setError(new Error('Chưa đăng nhập được. Sau khi xác minh email hoặc đổi mật khẩu, hãy đăng nhập lại.'));
    } finally {
      setBusy(false);
    }
  }

  const signOut = useCallback(async () => {
    outbox?.abort();
    const id = currentIDToken();
    try {
      if (api) await releaseNotificationDevice(api).catch(() => undefined);
      if (api && discovery?.endSessionEndpoint) {
        const params = new URLSearchParams({ client_id: env.EXPO_PUBLIC_OIDC_CLIENT_ID, post_logout_redirect_uri: redirectUri });
        if (id) params.set('id_token_hint', id);
        await WebBrowser.openAuthSessionAsync(discovery.endSessionEndpoint + '?' + params, redirectUri);
      }
    } finally {
      try {
        await clearSession();
      } finally {
        setAuthorized(false);
        await setAlerts(false).catch(() => undefined);
      }
    }
  }, [api, discovery, outbox]);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    let checking = false;
    const recover = async (foreground = false) => {
      if (checking || AppState.currentState === 'background') return;
      checking = true;
      try {
        const deleted = await resumeAccountDeletions(api ?? undefined, foreground);
        if (!active || !deleted) return;
        if ('unconfirmed' in deleted) {
          Alert.alert('Chưa xác nhận được yêu cầu xóa',
            'Bản nháp trên máy vẫn được giữ. Ứng dụng không tự gửi lại yêu cầu. Khi có mạng, vào Hồ sơ và cài đặt, chọn Xóa tài khoản và dữ liệu rồi xác nhận nếu bạn vẫn muốn xóa.');
          return;
        }
        await signOut().catch(() => undefined);
        Alert.alert('Đã nhận yêu cầu xóa', deleted.cleared
          ? 'Tài khoản đã bị khóa. Bạn đã đăng xuất trên thiết bị này.'
          : 'Ứng dụng sẽ thử dọn lại dữ liệu còn sót trên thiết bị này.');
      } finally {
        checking = false;
      }
    };
    void recover(true);
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') void recover(true); });
    // No network calls unless there is a persisted receipt to check.
    const timer = setInterval(() => void recover(), 30_000);
    return () => { active = false; clearInterval(timer); subscription.remove(); };
  }, [api, ready, signOut]);

  if (api && outbox) return <context.Provider value={{ api, signOut, outboxSignal: outbox.signal }}>{children}</context.Provider>;
  return <Page cover>
    <Brand />
    <Cover label="Hộp thời gian" title="Gặp nhau ở chỗ cũ">
      <Text style={{ color: palette.white, fontFamily: font.body, fontSize: 16, lineHeight: 25 }}>Để lại một lời nhắn ở nơi có ý nghĩa. Hẹn người thương đến mở đúng ngày.</Text>
    </Cover>
    {ready ? <Action label={discovery ? 'Đăng nhập' : 'Kết nối lại'} disabled={busy}
      onPress={() => discovery ? void signIn() : setAttempt(attempt + 1)} /> : <Loading />}
    <Problem error={error} />
    <Heading>Lần đầu ghé thăm?</Heading>
    <Copy>Trên trang đăng nhập, chọn Đăng ký để tạo tài khoản hoặc Quên mật khẩu để nhận email khôi phục.</Copy>
    <Caption>Sau khi mở link trong email, quay lại ứng dụng và đăng nhập nếu cần. Lời mời đang chờ sẽ hiện lại để bạn xác nhận.</Caption>
    <SupportLinks />
  </Page>;
}

export function useCapsuleSession() {
  const value = useContext(context);
  if (!value) throw new Error('Capsule session is required.');
  return value;
}
