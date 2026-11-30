import type { ExpoConfig } from 'expo/config';

function httpsOrigin(input?: string) {
  if (!input) return null;
  try {
    const url = new URL(input);
    if (url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      url.pathname === '/' && !url.search && !url.hash && url.hostname.includes('.')) return url;
  } catch {
    return null;
  }
  return null;
}

function isClientKey(input?: string) {
  if (!input) return false;
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(input)) return true;
  const jwt = input.split('.');
  if (jwt.length !== 3) return false;
  try {
    const payload = jwt[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload)).role === 'anon';
  } catch {
    return false;
  }
}

const mode = process.env.EXPO_PUBLIC_SALO_MODE;
const staging = mode === 'staging';
const connected = staging || mode === 'production';
const applicationId = staging ? 'app.salo.mobile.staging' : 'app.salo.mobile';
const inviteHost = mode === 'demo' ? undefined : httpsOrigin(process.env.EXPO_PUBLIC_INVITE_ORIGIN)?.hostname;
if (connected && !httpsOrigin(process.env.EXPO_PUBLIC_SUPABASE_URL)) {
  throw new Error(`Salo ${mode} requires EXPO_PUBLIC_SUPABASE_URL with a hosted HTTPS origin.`);
}
if (connected && !isClientKey(process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY)) {
  throw new Error(`Salo ${mode} requires a Supabase publishable or legacy anon key.`);
}
if (mode === 'production' && !inviteHost) {
  throw new Error('Salo production requires EXPO_PUBLIC_INVITE_ORIGIN with a public HTTPS origin.');
}

const config: ExpoConfig = {
  name: staging ? 'Salo Staging' : 'Salo',
  slug: 'salo-app',
  owner: 'dybapp',
  extra: {
    eas: {
      projectId: '86560796-e2f6-467f-a897-6cb9d8556a48',
    },
  },
  version: '0.1.0',
  orientation: 'portrait',
  scheme: staging ? 'salo-staging' : 'salo',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  ios: {
    bundleIdentifier: applicationId,
    supportsTablet: false,
    ...(inviteHost ? { associatedDomains: [`applinks:${inviteHost}`] } : {}),
  },
  android: {
    package: applicationId,
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      monochromeImage: './assets/adaptive-icon.png',
      backgroundColor: '#CAFA0B',
    },
    ...(inviteHost ? { intentFilters: [{
      action: 'VIEW', autoVerify: true, data: [{ scheme: 'https', host: inviteHost, pathPrefix: '/invite/' }],
      category: ['BROWSABLE', 'DEFAULT'],
    }] } : {}),
  },
  web: { bundler: 'metro', output: 'single', favicon: './assets/icon.png' },
  plugins: [
    'expo-router',
    'expo-web-browser',
    ['expo-image-picker', {
      photosPermission: 'Allow Salo to select a personal wallet QR from your photos.',
      cameraPermission: false,
      microphonePermission: false,
    }],
    ['expo-media-library', {
      photosPermission: 'Allow Salo to access selected photos.',
      savePhotosPermission: 'Allow Salo to save a wallet QR to your photos.',
      granularPermissions: ['photo'],
    }],
    ['expo-notifications', { color: '#CAFA0B', defaultChannel: 'trip-deadlines' }],
  ],
};

export default config;
