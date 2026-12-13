import * as AuthSession from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';

import { env } from '@/core/config/env';

const storageKey = 'capsules-oidc-refresh';
let session: AuthSession.TokenResponse | null = null;
let refresh: Promise<string | null> | null = null;
let revision = 0;
let writes = Promise.resolve();

function saveRefresh(value?: string) {
  const update = () => value ? SecureStore.setItemAsync(storageKey, value) : SecureStore.deleteItemAsync(storageKey);
  writes = writes.then(update, update);
  return writes;
}

export async function acceptSession(token: AuthSession.TokenResponse) {
  revision++;
  session = token;
  await saveRefresh(token.refreshToken);
}

export async function clearSession() {
  revision++;
  session = null;
  refresh = null;
  await saveRefresh();
}

export function currentIDToken() {
  return session?.idToken;
}

export function sessionRevision() {
  return revision;
}

export async function accessToken(discovery: AuthSession.DiscoveryDocument, force = false) {
  if (!force && session && session.issuedAt + (session.expiresIn ?? 60) > Date.now() / 1000 + 15) {
    return session.accessToken;
  }
  if (refresh) return refresh;
  const started = revision;
  const operation = (async () => {
    await writes;
    if (revision !== started) return null;
    const stored = session?.refreshToken ?? await SecureStore.getItemAsync(storageKey);
    if (!stored || revision !== started) return null;
    try {
      const token = await AuthSession.refreshAsync({ clientId: env.EXPO_PUBLIC_OIDC_CLIENT_ID, refreshToken: stored }, discovery);
      if (revision !== started) return null;
      session = token;
      await saveRefresh(token.refreshToken ?? stored);
      return token.accessToken;
    } catch (error) {
      if (revision === started && error instanceof AuthSession.TokenError && error.code === 'invalid_grant') {
        await clearSession();
        return null;
      }
      throw error;
    }
  })();
  refresh = operation;
  try {
    return await operation;
  } finally {
    if (refresh === operation) refresh = null;
  }
}
