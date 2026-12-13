import { rememberInvite } from '@/data/invitations';
import { parseInviteCode } from '@/domain/invitation';

export async function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  if (path.includes('oauthredirect')) return '/';
  const code = parseInviteCode(path);
  if (!code) return path;
  await rememberInvite(code).catch(() => undefined);
  return '/invite?code=' + code;
}
