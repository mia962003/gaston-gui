import { registerSW } from 'virtual:pwa-register'

// Gaston checks for a new version when it opens and whenever it comes back to the screen.
// A new version installs itself and the app reloads once, within a few seconds of opening.
export function keepUpToDate() {
  registerSW({
    immediate: true,
    onRegisteredSW(_url, reg) {
      if (!reg) return
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}) })
    },
  })
}
