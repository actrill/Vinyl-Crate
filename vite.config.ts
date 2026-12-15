import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In the desktop browser (npm run dev) the app talks to Discogs through these
// dev-server proxies. That avoids browser CORS limits and lets us send the
// User-Agent header Discogs requires (browsers refuse to set it themselves).
// On the phone, requests go through CapacitorHttp instead and these are unused.
const UA = 'CrateVinylApp/1.1 ( https://github.com/actrill/Vinyl-Crate ) dev-server';

import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  plugins: [react()],
  define: { 'import.meta.env.VITE_APP_VERSION': JSON.stringify(`${pkg.version}-dev`) },
  base: './',
  server: {
    proxy: {
      '/discogs-api': {
        target: 'https://api.discogs.com',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/discogs-api/, ''),
        headers: { 'User-Agent': UA },
      },
      // Other services used by previews, dates and updates (see src/api/http.ts).
      ...Object.fromEntries(['api.github.com', 'musicbrainz.org', 'www.wikidata.org', 'itunes.apple.com', 'www.googleapis.com'].map((host) => [
        `/ext/${host}`,
        { target: `https://${host}`, changeOrigin: true, rewrite: (p: string) => p.replace(`/ext/${host}`, ''), headers: { 'User-Agent': UA } },
      ])),
      '/discogs-img': {
        target: 'https://i.discogs.com',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/discogs-img/, ''),
        headers: { 'User-Agent': UA },
      },
    },
  },
  build: {
    target: 'es2022',
    // The app loads from the phone's storage, and the 3D shelf needs three.js up front.
    chunkSizeWarningLimit: 2000,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
} as import('vite').UserConfig);
