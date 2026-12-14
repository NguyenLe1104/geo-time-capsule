import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { Platform } from 'react-native';

import { env } from '@/core/config/env';
import { createAPI, type CapsuleAPI } from '@/data/api';
import { setAlerts } from '@/data/nearby-alerts';
import { releaseNotificationDevice } from '@/data/push';
import { acceptSession, accessToken, clearSession, currentIDToken } from '@/data/session';
import { Action, Copy, Loading, Page, Problem, Title } from './ui';

const context = createContext<{ api: CapsuleAPI; signOut: () => Promise<void> } | null>(null);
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
    const restore = async () => {
      try {
        const config = await AuthSession.fetchDiscoveryAsync(env.EXPO_PUBLIC_OIDC_ISSUER);
        const token = await accessToken(config);
        if (active) {
          setDiscovery(config);
          setAuthorized(Boolean(token));
          setError(null);
        }
      } catch {
        if (active) setError(new Error('Không thể kết nối Keycloak. Kiểm tra địa chỉ LAN và kết nối Wi-Fi.'));
      } finally {
        if (active) setReady(true);
      }
    };
    void restore();
    return () => { active = false; };
  }, [attempt]);

  const api = useMemo(() => authorized && discovery ? createAPI(discovery) : null, [authorized, discovery]);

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
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    const id = currentIDToken();
    try {
      if (api) await releaseNotificationDevice(api).catch(() => undefined);
      if (discovery?.endSessionEndpoint) {
        const params = new URLSearchParams({ client_id: env.EXPO_PUBLIC_OIDC_CLIENT_ID, post_logout_redirect_uri: redirectUri });
        if (id) params.set('id_token_hint', id);
        await WebBrowser.openAuthSessionAsync(discovery.endSessionEndpoint + '?' + params, redirectUri);
      }
    } finally {
      await clearSession();
      await setAlerts(false).catch(() => undefined);
      setAuthorized(false);
    }
  }

  if (api && authorized) return <context.Provider value={{ api, signOut }}>{children}</context.Provider>;
  return <Page>
    <Title>Hộp thời gian</Title>
    <Copy>Để lại một kỷ niệm ở một nơi có ý nghĩa. Hẹn gặp nhau đúng chỗ, đúng giờ.</Copy>
    {ready ? <Action label={discovery ? 'Đăng nhập' : 'Kết nối lại'} disabled={busy}
      onPress={() => discovery ? void signIn() : setAttempt(attempt + 1)} /> : <Loading />}
    <Problem error={error} />
  </Page>;
}

export function useCapsuleSession() {
  const value = useContext(context);
  if (!value) throw new Error('Capsule session is required.');
  return value;
}
