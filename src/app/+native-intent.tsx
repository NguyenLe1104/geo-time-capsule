// Expo Router receives the OIDC callback deep link as well as expo-auth-session.
// Keep the user on the home screen instead of navigating to a missing /oauthredirect route.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  return path.includes('oauthredirect') ? '/' : path;
}
