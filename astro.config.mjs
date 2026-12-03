// @ts-check
import { defineConfig } from 'astro/config';
import { satteri } from '@astrojs/markdown-satteri';
import preact from '@astrojs/preact';
import pagefind from 'astro-pagefind';
import { AstroPWAIntegration } from '@vite-pwa/astro';
import { zoneLinksPlugin } from './src/lib/zone-links.ts';

const base = '/witcher-board-game-helper';
const basePath = `${base}/`;

// SPEC 12.4–12.5. Pagefind — поиск FAQ и поля (R5.2), PWA — R6.1.
// Порядок важен: pagefind() пишет dist/pagefind/ до генерации precache-манифеста sw.js.
// Markdown — Sätteri (процессор Astro 7 по умолчанию) + ссылки `zone:` (SPEC 11.5.2).
export default defineConfig({
  site: 'https://croixani.github.io',
  base,
  trailingSlash: 'always',
  integrations: [
    preact(),
    pagefind(),
    AstroPWAIntegration({
      registerType: 'autoUpdate',
      injectRegister: 'script',
      base: basePath,
      scope: basePath,
      includeAssets: ['icons/apple-touch-icon.png'],
      manifest: {
        id: basePath,
        name: 'Ведьмак: помощник',
        short_name: 'Ведьмак',
        description: 'Фанатский помощник для настольной игры «Ведьмак: Старый мир»',
        lang: 'ru',
        start_url: basePath,
        scope: basePath,
        display: 'standalone',
        theme_color: '#14201a',
        background_color: '#0f1512',
        icons: [
          {
            src: 'icons/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icons/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icons/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      generateSW: {
        // Все страницы статические и precache'ятся (SPEC 12.5).
        navigateFallback: null,
        cleanupOutdatedCaches: true,
        // Query-параметры (?phase=…, ?q=…, pagefind ?ts=…) обрабатываются на клиенте.
        ignoreURLParametersMatching: [/.*/],
        globPatterns: [
          '**/*.{html,js,css,svg,webp,woff2,json}',
          'pagefind/**/*.{pagefind,pf_meta,pf_index,pf_filter,pf_fragment}',
        ],
        globIgnores: [
          'dev/**',
          // Мы используем только JS API pagefind.js (SPEC 10.2), готовые UI-бандлы не нужны.
          'pagefind/pagefind-{ui,component-ui,modular-ui,highlight}.{js,css}',
        ],
      },
    }),
  ],
  markdown: {
    processor: satteri({ mdastPlugins: [zoneLinksPlugin({ base })] }),
  },
});
