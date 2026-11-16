// Gaston's daily reminder, shown by the app's service worker
self.addEventListener('push', event => {
  let data = { title: 'Gaston', body: 'Tes cartes t’attendent.', url: '/' }
  try { data = { ...data, ...event.data.json() } } catch { /* keep the default */ }
  event.waitUntil(self.registration.showNotification(data.title, { body: data.body, icon: '/icon-192.png', badge: '/icon-192.png', data: { url: data.url }, tag: 'rappel' }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const url = event.notification.data?.url || '/'
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const open = list.find(c => 'focus' in c)
    return open ? open.focus() : self.clients.openWindow(url)
  }))
})
