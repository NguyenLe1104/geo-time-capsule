import type { ExpoConfig } from 'expo/config';

const locationWhenInUsePermission =
  'Allow $(PRODUCT_NAME) to use your location to show capsules nearby.';
const locationAlwaysAndWhenInUsePermission =
  'Allow $(PRODUCT_NAME) to check when you enter a capsule area while the app is in the background.';
const microphonePermission =
  'Allow $(PRODUCT_NAME) to record audio for your time capsules.';
const cameraPermission =
  'Allow $(PRODUCT_NAME) to take photos and record videos for your time capsules.';

const googleMapsApiKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
const easProjectID = process.env.EAS_PROJECT_ID?.trim() || '021f02b4-7611-4d76-ab91-15ef8b3ecbae';

const config: ExpoConfig = {
  name: 'geo-time-capsule',
  slug: process.env.EXPO_PROJECT_SLUG?.trim() || 'geo-timecapsule',
  owner: process.env.EXPO_ACCOUNT_OWNER?.trim() || 'nguyenle114s-team',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'com.geotimecapsule.app',
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: 'com.geotimecapsule.app',
    icon: './assets/expo.icon',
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
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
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
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    'expo-asset',
    'expo-maps',
    'expo-notifications',
    'expo-secure-store',
    ['expo-build-properties', { android: { usesCleartextTraffic: process.env.APP_VARIANT === 'local' } }],
    ['expo-image-picker', { cameraPermission, microphonePermission }],
    [
      'expo-splash-screen',
      {
        backgroundColor: '#208AEF',
        image: './assets/images/splash-icon.png',
        imageWidth: 76,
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
    androidMapsEnabled: Boolean(googleMapsApiKey),
    eas: { projectId: easProjectID },
  },
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
};

export default config;
