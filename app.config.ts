import type { ExpoConfig } from 'expo/config';

const locationWhenInUsePermission =
  'Allow $(PRODUCT_NAME) to use your location to show capsules nearby.';
const locationAlwaysAndWhenInUsePermission =
  'Allow $(PRODUCT_NAME) to check when you enter a capsule area while the app is in the background.';
const microphonePermission =
  'Allow $(PRODUCT_NAME) to record audio for your time capsules.';
const cameraPermission =
  'Allow $(PRODUCT_NAME) to take capsule photos and scan invitation QR codes.';

const googleMapsApiKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
const googleServicesFile = process.env.GOOGLE_SERVICES_JSON?.trim();
const easProjectID = process.env.EAS_PROJECT_ID?.trim() || '021f02b4-7611-4d76-ab91-15ef8b3ecbae';
const betaOrigin = process.env.APP_VARIANT === 'beta' ? process.env.GEO_BETA_ORIGIN?.trim() : undefined;
// Public UI capabilities only. Keycloak still enforces the realm's access policy.
const local = !process.env.APP_VARIANT || process.env.APP_VARIANT === 'local';
const production = process.env.APP_VARIANT === 'production';
if (process.env.APP_VARIANT === 'beta') {
  const origin = betaOrigin && new URL(betaOrigin);
  if (!origin || origin.protocol !== 'https:' || origin.href !== origin.origin + '/') {
    throw new Error('GEO_BETA_ORIGIN must be an HTTPS origin.');
  }
}

if (process.env.APP_VARIANT === 'production') {
  for (const value of [process.env.EXPO_PUBLIC_API_BASE_URL, process.env.EXPO_PUBLIC_OIDC_ISSUER, process.env.EXPO_PUBLIC_INVITE_BASE_URL]) {
    const url = value && new URL(value);
    if (!url || url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
      throw new Error('Production requires public HTTPS API, OIDC and invitation URLs.');
    }
  }
}

const config: ExpoConfig = {
  name: 'geo-time-capsule',
  slug: process.env.EXPO_PROJECT_SLUG?.trim() || 'geo-timecapsule',
  owner: process.env.EXPO_ACCOUNT_OWNER?.trim() || 'nguyenle114s-team',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/ben/icon.png',
  scheme: 'com.geotimecapsule.app',
  userInterfaceStyle: 'light',
  ios: {
    bundleIdentifier: 'com.geotimecapsule.app',
    infoPlist: {
      NSLocationWhenInUseUsageDescription: locationWhenInUsePermission,
      NSLocationAlwaysAndWhenInUseUsageDescription: locationAlwaysAndWhenInUsePermission,
      UIBackgroundModes: ['location', 'fetch'],
      NSMicrophoneUsageDescription: microphonePermission,
      NSCameraUsageDescription: cameraPermission,
    },
  },
  android: {
    package: 'com.geotimecapsule.app',
    googleServicesFile,
    adaptiveIcon: {
      backgroundColor: '#FFFFFF',
      foregroundImage: './assets/ben/foreground.png',
    },
    predictiveBackGestureEnabled: false,
    permissions: [
      'android.permission.ACCESS_COARSE_LOCATION',
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_LOCATION',
      'android.permission.RECORD_AUDIO',
      'android.permission.CAMERA',
    ],
    config: googleMapsApiKey ? { googleMaps: { apiKey: googleMapsApiKey } } : undefined,
  },
  web: {
    output: 'server',
    favicon: './assets/ben/icon.png',
  },
  plugins: [
    'expo-router',
    'expo-asset',
    'expo-maps',
    'expo-notifications',
    'expo-secure-store',
    'expo-sharing',
    ['expo-media-library', {
      granularPermissions: [],
      savePhotosPermission: 'Cho phép $(PRODUCT_NAME) lưu thẻ Polaroid vào thư viện ảnh.',
    }],
    ['expo-build-properties', { android: { usesCleartextTraffic: process.env.APP_VARIANT === 'local' } }],
    ['expo-image-picker', { cameraPermission, microphonePermission }],
    [
      'expo-splash-screen',
      {
        backgroundColor: '#FFFFFF',
        image: './assets/ben/splash.png',
        imageWidth: 104,
      },
    ],
    [
      'expo-location',
      {
        locationWhenInUsePermission,
        locationAlwaysAndWhenInUsePermission,
        isIosBackgroundLocationEnabled: true,
        isAndroidBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
      },
    ],
    [
      'expo-audio',
      {
        microphonePermission,
        enableBackgroundPlayback: false,
      },
    ],
    ['expo-camera', { cameraPermission, microphonePermission }],
  ],
  extra: {
    account: {
      registration: local || (production && process.env.AUTH_REGISTRATION === 'true'),
      recovery: local || (production && process.env.AUTH_RECOVERY === 'true'),
      google: production && process.env.AUTH_GOOGLE === 'true',
      apple: production && process.env.AUTH_APPLE === 'true',
    },
    androidMapsEnabled: Boolean(googleMapsApiKey),
    betaOrigin,
    eas: { projectId: easProjectID },
  },
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
};

export default config;
