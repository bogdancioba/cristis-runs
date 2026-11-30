import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'ro.clsindustries.cristisruns',
  appName: 'Cristis Runs',
  webDir: 'dist',
  android: {
    backgroundColor: '#0f1d19',
  },
  plugins: {
    SystemBars: {
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;
