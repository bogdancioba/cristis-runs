import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  // Relative base: the built app works from any folder or sub-path (GitHub Pages, Netlify, own server…).
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: './',
        name: 'Cristis Runs',
        short_name: 'Cristis Runs',
        description: 'Jurnalul personal de alergare: alergări, intervale, concursuri și statistici.',
        lang: 'ro',
        dir: 'ltr',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0f1d19',
        theme_color: '#0f1d19',
        categories: ['sports', 'health', 'fitness'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Adaugă alergare', short_name: 'Adaugă', url: './#/adauga', icons: [{ src: 'icons/shortcut-add-96.png', sizes: '96x96' }] },
          { name: 'Statistici', short_name: 'Statistici', url: './#/statistici', icons: [{ src: 'icons/shortcut-stats-96.png', sizes: '96x96' }] },
        ],
        screenshots: [
          { src: 'screenshots/acasa.png', sizes: '1080x2340', type: 'image/png', form_factor: 'narrow', label: 'Ecranul principal' },
          { src: 'screenshots/statistici.png', sizes: '1080x2340', type: 'image/png', form_factor: 'narrow', label: 'Statistici lunare' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}'],
        globIgnores: ['screenshots/**'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
      devOptions: { enabled: false },
    }),
  ],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 800,
  },
});
