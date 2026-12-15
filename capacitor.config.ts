import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.crate.vinyl',
  appName: 'Crate',
  webDir: 'dist',
  backgroundColor: '#2A2D31',
  server: {
    // The app is served from https://app.crate.vinyl (a local origin, never on
    // the network). YouTube's embedded player requires apps to identify
    // themselves in the Referer header as https://<app ID>; see
    // developers.google.com/youtube/terms/required-minimum-functionality.
    // Crate 1.0 used https://localhost; LegacyDataPlugin.java moves its data.
    hostname: 'app.crate.vinyl',
    androidScheme: 'https',
  },
  android: {
    // Discogs images are cached to app storage and served from the local
    // origin, so mixed content is never needed.
    allowMixedContent: false,
  },
  plugins: {
    // Edge-to-edge with safe-area insets exposed to CSS as --safe-area-inset-*.
    SystemBars: { insetsHandling: 'css', initialViewportFitValueHint: 'cover', style: 'DARK' },
    CapacitorHttp: { enabled: false }, // we call CapacitorHttp explicitly; leave fetch alone
    LocalNotifications: {
      smallIcon: 'ic_stat_crate',
      iconColor: '#B8913E',
    },
  },
};

export default config;
