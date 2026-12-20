import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.aurabeat.app',
  appName: 'AURABEAT',
  webDir: 'dist',
  backgroundColor: '#070707',
  server: {
    androidScheme: 'https',
    allowNavigation: ['youtube.com', '*.youtube.com', 'youtu.be', '*.ytimg.com', 'aurabeatt.vercel.app'],
  },
  android: {
    allowMixedContent: true,
    backgroundColor: '#070707',
  },
};

export default config;
