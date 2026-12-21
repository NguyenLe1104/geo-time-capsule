import { z } from 'zod';

const accountSchema = z.object({
  registration: z.boolean(), recovery: z.boolean(), google: z.boolean(), apple: z.boolean(),
});

export type SignInMethod = 'login' | 'register' | 'recover' | 'google' | 'apple';

export function accountOptions(value: unknown, platform: string) {
  const parsed = accountSchema.safeParse(value);
  if (!parsed.success) return { registration: false, recovery: false, google: false, apple: false };
  const options = parsed.data;
  return { ...options, google: options.google && (platform !== 'ios' || options.apple) };
}

export function authorizationTarget(issuer: string, endpoint: string, method: SignInMethod) {
  // Keep PKCE, state and the callback for registration and recovery as well as sign-in.
  const base = issuer.replace(/\/$/, '');
  if (endpoint !== base + '/protocol/openid-connect/auth') throw new Error('Unknown authorization endpoint');
  const extraParams: Record<string, string> = { kc_locale: 'vi' };
  if (method === 'register') extraParams.prompt = 'create';
  if (method === 'google' || method === 'apple') extraParams.kc_idp_hint = method;
  return {
    authorizationEndpoint: method === 'recover' ? base + '/protocol/openid-connect/forgot-credentials' : endpoint,
    extraParams,
  };
}
