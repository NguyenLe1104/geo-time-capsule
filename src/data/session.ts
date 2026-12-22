import * as AuthSession from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';
import { createMMKV } from 'react-native-mmkv';

import { env } from '@/core/config/env';
import { clearAnniversaries } from './anniversaries';

const storageKey = 'capsules-oidc-refresh';
const deletionKey = 'capsules-oidc-deletion';
// A boolean only. Credentials and deletion receipts never leave SecureStore.
const restoreGuard = createMMKV({ id: 'capsule-session-state' });
let session: AuthSession.TokenResponse | null = null;
let refresh: Promise<string | null> | null = null;
let revision = 0;
let writes = Promise.resolve();

async function removeRefresh() {
  try {
    await SecureStore.deleteItemAsync(storageKey);
  } catch (error) {
    // If deletion alone failed, leave no usable credential for a cold start.
    await SecureStore.setItemAsync(storageKey, '');
    throw error;
  }
}

function saveRefresh(value?: string, changeAccount = false) {
  const update = async () => {
    if (changeAccount) {
      try {
        await removeRefresh();
      } finally {
        await SecureStore.deleteItemAsync(deletionKey);
      }
    }
    if (value) await SecureStore.setItemAsync(storageKey, value);
    else if (!changeAccount) await removeRefresh();
  };
  writes = writes.then(update, update);
  return writes;
}

// A native scheduling failure must never prevent revoking a local session.
// clearAnniversaries retries, and the next login sweeps stale reminders again.
async function retireReminders() {
  try {
    await clearAnniversaries();
  } catch {
    console.warn('Chưa hủy được nhắc kỷ niệm. Sẽ thử lại khi đăng nhập.');
  }
}

function beginAccountChange() {
  revision++;
  session = null;
  refresh = null;
  try {
    restoreGuard.set('blocked', true);
  } catch {
    // Always attempt the credential cleanup even if the separate flag fails.
    console.warn('Chưa ghi được trạng thái đăng xuất trên thiết bị.');
  }
  return revision;
}

export async function acceptSession(token: AuthSession.TokenResponse) {
  const started = beginAccountChange();
  await Promise.all([saveRefresh(token.refreshToken, true), retireReminders()]);
  if (started !== revision) throw new Error('Phiên đăng nhập đã thay đổi.');
  restoreGuard.remove('blocked');
  session = token;
}

export async function clearSession() {
  beginAccountChange();
  await Promise.all([saveRefresh(undefined, true), retireReminders()]);
}

// A receipt stays bound across token refresh and process restart, never across logins.
export function bindDeletionReceipt(receipt: string, expectedRevision: number) {
  if (expectedRevision !== revision) throw new Error('Phiên đăng nhập đã thay đổi.');
  const update = () => SecureStore.setItemAsync(deletionKey, receipt);
  writes = writes.then(update, update);
  return writes;
}

export async function isSessionReceipt(receipt: string) {
  await writes;
  if (restoreGuard.getBoolean('blocked')) return false;
  return await SecureStore.getItemAsync(deletionKey) === receipt;
}

export function currentIDToken() {
  return session?.idToken;
}

export function sessionRevision() {
  return revision;
}

// A shared refresh can outlive a cancelled screen. Only the winning result may
// update the session or SecureStore, even if the native request resolves later.
async function refreshToken(stored: string, discovery: AuthSession.DiscoveryDocument) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Quá thời gian làm mới phiên. Hãy thử lại.')), 25_000);
  });
  try {
    return await Promise.race([
      AuthSession.refreshAsync({ clientId: env.EXPO_PUBLIC_OIDC_CLIENT_ID, refreshToken: stored }, discovery),
      deadline,
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function accessToken(discovery: AuthSession.DiscoveryDocument, force = false, rejectedToken?: string) {
  // A late 401 for a superseded token must not rotate the fresh credential again.
  const alreadyRotated = rejectedToken !== undefined && rejectedToken !== session?.accessToken;
  if (session && (!force || alreadyRotated) && session.issuedAt + (session.expiresIn ?? 60) > Date.now() / 1000 + 15) {
    return session.accessToken;
  }
  if (refresh) return refresh;
  const started = revision;
  const operation = (async () => {
    await writes;
    if (revision !== started || restoreGuard.getBoolean('blocked')) return null;
    const stored = session?.refreshToken ?? await SecureStore.getItemAsync(storageKey);
    if (!stored || revision !== started) return null;
    try {
      const token = await refreshToken(stored, discovery);
      if (revision !== started) return null;
      session = token;
      await saveRefresh(token.refreshToken ?? stored);
      return revision === started ? token.accessToken : null;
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
