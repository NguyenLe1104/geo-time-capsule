import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';

import { env } from '@/core/config/env';
import { authorizationTarget, type SignInMethod } from '@/domain/auth';
import { acceptSession, sessionRevision } from './session';

export const redirectUri = 'com.geotimecapsule.app://oauthredirect';

// When registration finishes in a different tab there may be a browser session
// without an app token. Keycloak asks for confirmation when no ID token is sent.
export async function endBrowserSession(discovery: AuthSession.DiscoveryDocument, idToken?: string) {
  const endpoint = discovery.endSessionEndpoint;
  if (endpoint !== env.EXPO_PUBLIC_OIDC_ISSUER.replace(/\/$/, '') + '/protocol/openid-connect/logout') {
    throw new Error('Unknown logout endpoint');
  }
  const params = new URLSearchParams({ client_id: env.EXPO_PUBLIC_OIDC_CLIENT_ID, post_logout_redirect_uri: redirectUri });
  if (idToken) params.set('id_token_hint', idToken);
  const result = await WebBrowser.openAuthSessionAsync(endpoint + '?' + params, redirectUri);
  return result.type === 'success';
}

export async function authenticate(discovery: AuthSession.DiscoveryDocument, method: SignInMethod) {
  const revision = sessionRevision();
  const clientId = env.EXPO_PUBLIC_OIDC_CLIENT_ID;
  if (!discovery.authorizationEndpoint) throw new Error('Missing authorization endpoint');
  const target = authorizationTarget(env.EXPO_PUBLIC_OIDC_ISSUER, discovery.authorizationEndpoint, method);
  const request = new AuthSession.AuthRequest({
    clientId, redirectUri, extraParams: target.extraParams,
    responseType: AuthSession.ResponseType.Code, scopes: ['openid', 'profile'], usePKCE: true,
  });
  const result = await request.promptAsync({ ...discovery, authorizationEndpoint: target.authorizationEndpoint });
  if (result.type === 'cancel' || result.type === 'dismiss') return false;
  if (result.type !== 'success' || !request.codeVerifier || !result.params.code ||
      result.params.state !== request.state) throw new Error('Invalid authorization response');
  if (sessionRevision() !== revision) return false;
  const token = await AuthSession.exchangeCodeAsync({
    clientId, code: result.params.code, redirectUri, extraParams: { code_verifier: request.codeVerifier },
  }, discovery);
  if (sessionRevision() !== revision) return false;
  await acceptSession(token);
  return true;
}
