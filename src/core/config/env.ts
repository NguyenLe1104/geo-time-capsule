import Constants from 'expo-constants';
import { z } from 'zod';

const schema = z.object({
  EXPO_PUBLIC_API_BASE_URL: z.url({ protocol: /^https?$/ }),
  EXPO_PUBLIC_OIDC_ISSUER: z.url({ protocol: /^https?$/ }),
  EXPO_PUBLIC_OIDC_CLIENT_ID: z.string().min(1),
  EXPO_PUBLIC_INVITE_BASE_URL: z.url({ protocol: /^https$/ }).optional(),
});

const beta = z.url({ protocol: /^https$/ }).safeParse(Constants.expoConfig?.extra?.betaOrigin);
const betaOrigin = beta.success ? new URL(beta.data).origin : undefined;
const parsed = schema.safeParse({
  EXPO_PUBLIC_API_BASE_URL: betaOrigin ?? process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:18080',
  EXPO_PUBLIC_OIDC_ISSUER: betaOrigin ? betaOrigin + '/auth/realms/capsules' :
    process.env.EXPO_PUBLIC_OIDC_ISSUER ?? 'http://localhost:18081/realms/capsules',
  EXPO_PUBLIC_OIDC_CLIENT_ID: process.env.EXPO_PUBLIC_OIDC_CLIENT_ID ?? 'capsule-mobile',
  EXPO_PUBLIC_INVITE_BASE_URL: betaOrigin ?? (process.env.EXPO_PUBLIC_INVITE_BASE_URL?.trim() || undefined),
});
if (!parsed.success) {
  throw new Error('Invalid client configuration: ' + parsed.error.issues.map((issue) => issue.path.join('.')).join(', '));
}
export const env = parsed.data;
