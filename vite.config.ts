import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { readFileSync } from 'node:fs';
import {defineConfig} from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(), 
      tailwindcss(),
      {
        name: 'game-font-licenses',
        generateBundle() {
          for (const font of ['inter', 'space-grotesk', 'jetbrains-mono']) {
            this.emitFile({
              type: 'asset',
              fileName: 'licenses/' + font + '.txt',
              source: readFileSync(path.resolve('node_modules/@fontsource-variable', font, 'LICENSE'), 'utf8'),
            });
          }
        },
      },
      VitePWA({
        // Keep the running tab and its lazy chunks on the same version.
        // The waiting worker takes over after the last game tab closes.
        registerType: 'prompt',
        workbox: {
          skipWaiting: false,
          clientsClaim: true,
          globPatterns: ['**/*.{js,css,html,png,jpg,webp,svg,mp4,woff2}', 'licenses/*.txt'],
        },
        manifest: {
          name: 'ELEMENTAL BATTLEGROUND',
          short_name: 'Elemental RPG',
          description: 'Realtime Elemental RPG Simulator',
          theme_color: '#0f172a',
          background_color: '#02050c',
          display: 'standalone',
          orientation: 'landscape',
          start_url: '/',
          icons: [
            {
              src: 'icon-192.png',
              sizes: '192x192',
              type: 'image/png'
            },
            {
              src: 'icon-512.png',
              sizes: '512x512',
              type: 'image/png'
            },
            {
              src: 'icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable'
            }
          ]
        }
      })
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
      preserveSymlinks: true,
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('/src/data/story/campaign/') || id.includes('/src/data/story/characters/')) return 'story-scripts';
            if (/\/src\/data\/(characters|weapons|quests)\.ts$/.test(id)) return 'game-catalog';
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('lucide-react')) return 'icons-vendor';
            if (id.includes('motion')) return 'motion-vendor';
            if (id.includes('react') || id.includes('scheduler')) return 'react-vendor';
            return 'vendor';
          }
        }
      }
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify; file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
