import { createMMKV } from 'react-native-mmkv';

const steps = createMMKV({ id: 'capsule-first-steps' });

export function needsFirstSteps(owner: string) {
  try {
    return !steps.getBoolean(owner);
  } catch {
    // Optional guidance must never block access to the account.
    return false;
  }
}

export function finishFirstSteps(owner: string) {
  steps.set(owner, true);
}

export function forgetFirstSteps(owner: string) {
  steps.remove(owner);
}
