/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import type { Plugin } from 'vite'
import { trailOutlines } from './scripts/vite-trail-outlines.mjs'
import { createReadStream, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** Serves the museum's private 3D models (private/immersive/<id>/<id>.glb) to the local dev server only. */
function localTemple(): Plugin {
  return {
    name: 'local-temple',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__immersive/', (req, res) => {
        const loopback = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')
        const localHost = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? '')
        if (!loopback || !localHost || req.headers['sec-fetch-site'] === 'cross-site' || req.method !== 'GET') {
          res.writeHead(403).end()
          return
        }
        const id = /^\/([a-z0-9]+(?:-[a-z0-9]+)*)\.glb$/.exec(req.url ?? '')?.[1]
        if (!id) {
          res.writeHead(404).end()
          return
        }
        const model = fileURLToPath(new URL(`./private/immersive/${id}/${id}.glb`, import.meta.url))
        const file = statSync(model, { throwIfNoEntry: false })
        if (!file?.isFile()) {
          res.writeHead(404).end()
          return
        }
        res.writeHead(200, {
          'Content-Type': 'model/gltf-binary',
          'Content-Length': file.size,
          'Cache-Control': 'no-store',
          'Cross-Origin-Resource-Policy': 'same-origin',
        })
        const stream = createReadStream(model)
        stream.on('error', () => res.destroy())
        res.on('close', () => stream.destroy())
        stream.pipe(res)
      })
    },
  }
}

/** The app only needs id/tipo/dia/ambiente from content/midia.json; generation prompts stay out of the bundle. */
function slimMediaCatalog(): Plugin {
  return {
    name: 'slim-media-catalog',
    enforce: 'pre',
    transform(code, id) {
      if (!id.split('\\').join('/').endsWith('/content/midia.json')) return
      const data = JSON.parse(code) as { itens: Record<string, unknown>[] }
      const itens = data.itens.map(({ id, tipo, dia, ambiente }) => ({ id, tipo, dia, ambiente }))
      return { code: JSON.stringify({ itens }), map: null }
    },
  }
}

export default defineConfig({
  plugins: [
    localTemple(),
    slimMediaCatalog(),
    trailOutlines(),
    react(),
    VitePWA({
      registerType: 'prompt',
      devOptions: { enabled: process.env.PAO_DEV_PWA === '1' },
      includeAssets: ['icons/brand-*.svg', 'icons/apple-touch-icon.png', 'icons/favicon-32.png', 'icons/favicon.svg'],
      manifest: {
        name: 'A Palavra em Ordem',
        short_name: 'Palavra em Ordem',
        description: 'Entender a Bíblia inteira, em ordem, 5 minutos por dia.',
        lang: 'pt-BR',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#222231',
        theme_color: '#f6eee6',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: {
        clientsClaim: true,
        // App shell + all lesson content (the JSON is bundled into the JS) work offline from the first visit.
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        // The Supabase client is a lazy chunk: downloaded only when account features are used.
        // Large illustrations stay on demand, including the character portraits.
        // The landing page (/lp/) and its GSAP/Lenis chunks are not part of the app shell.
        globIgnores: [
          '**/supabase-*.js', 'media/**', 'persons/**', 'lp/**', '**/lp-*.js', '**/lp-*.css',
          'povos/**', 'civilizacoes/**', 'acontecimentos/**', 'icons/maskable-512.png',
        ],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/lp(\/|$)/],
        importScripts: ['/reminder-sw.js'],
        runtimeCaching: [
          {
            // Images, videos and sounds (and the study covers) are cached as they are visited.
            // Same origin only: the Bible narration on audio.apalavraemordem.com.br streams straight from R2.
            urlPattern: ({ url, sameOrigin }) => sameOrigin && (url.pathname.startsWith('/media/') || url.pathname.startsWith('/audio/') || url.pathname.startsWith('/estudos/')),
            handler: 'CacheFirst',
            options: {
              cacheName: 'pao-media',
              rangeRequests: true,
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 60 },
            },
          },
          {
            // Cross-references, one file per book. The path carries the data version, so cache-first is safe.
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/xref/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'pao-xref',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 70, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'pao-font-css' },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.gstatic.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'pao-fonts',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
    }),
  ],
  build: {
    rollupOptions: {
      // Two pages: the app (/) and the sales landing page (/lp/).
      input: { main: 'index.html', lp: 'lp/index.html' },
      output: {
        manualChunks: (id) =>
          id.includes('node_modules/@supabase/') ? 'supabase'
          : /node_modules[\\/](gsap|lenis)[\\/]/.test(id) ? 'lp-vendor'
          : undefined,
      },
    },
  },
  server: {
    host: true,
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/private/**'] },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'supabase/functions/**/*.test.ts', 'scripts/**/*.test.mjs'],
  },
})
