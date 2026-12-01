import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.camiguin.market',
  appName: 'Camiguin Market',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
};

export default config;
