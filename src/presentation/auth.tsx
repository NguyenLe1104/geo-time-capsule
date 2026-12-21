import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { Alert, AppState, Platform } from 'react-native';

import { env } from '@/core/config/env';
import { resumeAccountDeletions } from '@/data/account-deletion';
import { createAPI, type CapsuleAPI } from '@/data/api';
import { authenticate, endBrowserSession } from '@/data/auth-flow';
import { hasQueuedDrafts } from '@/data/drafts';
import { setAlerts } from '@/data/nearby-alerts';
import { releaseNotificationDevice } from '@/data/push';
import { accessToken, clearSession, currentIDToken } from '@/data/session';
import type { SignInMethod } from '@/domain/auth';
import { AuthWelcome } from './auth-welcome';
import { Copy, Page, Title } from './ui';

const context = createContext<{ api: CapsuleAPI; signOut: () => Promise<void>; outboxSignal: AbortSignal } | null>(null);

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
  const [offerSwitch, setOfferSwitch] = useState(false);
  const inFlight = useRef(false);
  const [status, setStatus] = useState('');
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

  async function accountAction(method: SignInMethod | 'browser-logout') {
    if (!discovery || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setStatus('');
    setError(null);
    try {
      if (method === 'browser-logout') {
        if (await endBrowserSession(discovery)) setOfferSwitch(false);
      } else if (await authenticate(discovery, method)) {
        setOfferSwitch(false);
        setAuthorized(true);
      } else {
        setOfferSwitch(true);
        if (method === 'recover' || method === 'register') {
          setStatus('Nếu đã nhận email, hãy mở liên kết trong thư rồi quay lại đăng nhập.');
        }
      }
    } catch {
      setOfferSwitch(true);
      setError(new Error(method === 'browser-logout' ? 'Chưa đóng được phiên trình duyệt. Hãy thử lại.'
        : 'Chưa thể xác thực tài khoản. Hãy thử lại hoặc chọn cách đăng nhập khác.'));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const signOut = useCallback(async () => {
    outbox?.abort();
    const id = currentIDToken();
    try {
      if (api) await releaseNotificationDevice(api).catch(() => undefined);
      if (api && discovery?.endSessionEndpoint) {
        const closed = await endBrowserSession(discovery, id).catch(() => false);
        if (!closed) {
          setOfferSwitch(true);
          setStatus('Trình duyệt có thể vẫn nhớ tài khoản này. Hãy đăng xuất khỏi trình duyệt trước khi đổi tài khoản.');
        }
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
  return <AuthWelcome ready={ready} connected={!!discovery} busy={busy} status={status} error={error}
    closeBrowserSession={offerSwitch && discovery?.endSessionEndpoint ? () => void accountAction('browser-logout') : undefined}
    start={method => void accountAction(method)} connect={() => {
      setReady(false);
      setError(null);
      setAttempt(attempt + 1);
    }} />;
}

export function useCapsuleSession() {
  const value = useContext(context);
  if (!value) throw new Error('Capsule session is required.');
  return value;
}
