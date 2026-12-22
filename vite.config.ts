import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { createHash } from 'node:crypto'
import type { Plugin } from 'vite'

function offlineAssets(): Plugin {
  return {
    name: 'offline-assets',
    enforce: 'post',
    generateBundle(_, bundle) {
      const files = [...Object.keys(bundle), 'favicon.svg', 'icons.svg'].sort()
      const version = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 16)
      const source = `
const cacheName = ${JSON.stringify(`aces-offline-${version}`)};
const assets = ${JSON.stringify(files)};
const urls = assets.map(path => new URL(path, self.registration.scope).href);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(urls)));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('aces-offline-') && key !== cacheName).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  event.respondWith(caches.open(cacheName).then(async cache => {
    if (request.mode === 'navigate') return (await cache.match(new URL('index.html', self.registration.scope).href, { ignoreVary: true })) || fetch(request);
    return (await cache.match(request, { ignoreVary: true })) || fetch(request);
  }));
});
`
      this.emitFile({ type: 'asset', fileName: 'service-worker.js', source })
    },
  }
}

export default defineConfig(({ command }) => ({
  base: process.env.VITE_BASE_URL ?? (command === 'build' ? '/battletech-aces-toolkit/' : '/'),
  plugins: [vue(), tailwindcss(), offlineAssets()],
}))
