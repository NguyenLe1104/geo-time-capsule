import * as WebBrowser from 'expo-web-browser';

import { env } from '@/core/config/env';

export async function openSupportPage(path: '/privacy' | '/support' | '/delete-account') {
  await WebBrowser.openBrowserAsync(new URL(path, env.EXPO_PUBLIC_API_BASE_URL).href);
}
