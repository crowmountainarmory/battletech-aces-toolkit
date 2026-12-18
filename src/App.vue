<script setup lang="ts">
import { onMounted, ref } from 'vue'

const offlineError = ref('')

onMounted(() => {
  if (!import.meta.env.PROD) return
  const reportFailure = () => {
    offlineError.value = 'Offline assets could not be cached. Check your connection and browser storage, then reload.'
  }
  if (!('serviceWorker' in navigator)) {
    reportFailure()
    return
  }
  void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}service-worker.js`).then((registration) => {
    const watchInstall = () => {
      const worker = registration.installing
      let installed = false
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' || worker.state === 'activated') installed = true
        if (worker.state === 'redundant' && !installed) reportFailure()
      })
    }
    watchInstall()
    registration.addEventListener('updatefound', watchInstall)
  }).catch((error: unknown) => {
    console.error('Unable to register offline assets.', error)
    reportFailure()
  })
})
</script>

<template>
  <p v-if="offlineError" role="alert" class="fixed left-4 bottom-4 z-50 max-w-sm rounded-lg border border-red-400/40 bg-red-950 p-3 text-sm text-red-200">{{ offlineError }}</p>
  <RouterView />
</template>
