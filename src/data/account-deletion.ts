import { APIError, type CapsuleAPI } from './api';
import { removeAccountDrafts } from './drafts';
import { clearPendingInvite, clearSentInvite, pendingInvite } from './invitations';
import { forgetDeletedDevice } from './push';

export async function requestAccountDeletion(api: CapsuleAPI, owner: string) {
  // SecureStore cannot enumerate codes. Read the owner's invitation IDs before access ends.
  const invitations = await api.invitations();
  const pending = await pendingInvite();
  try {
    await api.requestDeletion('DELETE');
  } catch (error) {
    // A lost response must not strand an already disabled account on the device.
    if (!(error instanceof APIError && error.code === 'account_deleted')) {
      const deleted = await api.me().then(() => false, (failure: unknown) =>
        failure instanceof APIError && failure.code === 'account_deleted');
      if (!deleted) throw error;
    }
  }
  const cleanup = await Promise.allSettled([
    Promise.resolve().then(() => removeAccountDrafts(owner)),
    forgetDeletedDevice(api, owner),
    pending && clearPendingInvite(pending),
    ...invitations.map(({ capsule_id }) => clearSentInvite(capsule_id)),
  ]);
  return { cleared: cleanup.every((result) => result.status === 'fulfilled') };
}
