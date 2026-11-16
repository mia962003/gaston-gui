import { DAY_STARTS_AT, dayKey } from './dates'
import { db, getSettings, saveSettings } from './db'

// Daily reminder: the phone gives Gaston's server an anonymous push address, and the server
// sends a notification at the chosen time unless today's review is already done.
// On iPhone this only works once Gaston is on the home screen.

export type ReminderResult = 'ok' | 'unsupported' | 'denied' | `error:${string}`

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
export const pushGranted = () => pushSupported() && Notification.permission === 'granted'

const post = (path: string, body: object) =>
  fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json() })

const b64u = (buf: ArrayBuffer | null) => buf ? btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : ''

// when today's review is done: no reminder until tomorrow starts (5am)
async function doneUntil() {
  const d = await db.days.get(dayKey())
  if (!d?.done) return 0
  const a = new Date(Date.now() - DAY_STARTS_AT * 3600_000)
  return new Date(a.getFullYear(), a.getMonth(), a.getDate() + 1, DAY_STARTS_AT).getTime()
}

const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0))

// each step fails with a short code, shown in the toast, so a problem can be traced
const step = async <T>(code: string, f: () => Promise<T>) => {
  try { return await f() } catch (e) { throw new Error(`${code}-${e instanceof Error ? (e.name !== 'Error' ? e.name : e.message) : 'x'}`) }
}

async function subscription(create: boolean) {
  const reg = await step('sw', () => navigator.serviceWorker.ready)
  let sub = await reg.pushManager.getSubscription()
  if (!create) return sub
  const { key } = await step('cle', () => fetch('/api/push/key').then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json() })) as { key: string }
  if (sub && b64u(sub.options.applicationServerKey) !== key) { await sub.unsubscribe().catch(() => {}); sub = null }
  return sub ?? step('abo', () => reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64u(key) }))
}

async function register(time: string) {
  const sub = await subscription(true)
  await step('serveur', () => post('/api/push/subscribe', { sub: sub!.toJSON(), time, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, doneUntil: 0 }))
  reminderDone()
}

// Called from a tap (the permission prompt needs one)
export async function enableReminder(time: string): Promise<ReminderResult> {
  if (!pushSupported()) return 'unsupported'
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') return 'denied'
  try { await register(time); return 'ok' } catch (e) { return `error:${e instanceof Error ? e.message : 'x'}` }
}

export async function disableReminder() {
  if (!pushSupported()) return
  try {
    const sub = await subscription(false)
    if (sub) { await post('/api/push/unsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe() }
  } catch { /* nothing to undo */ }
}

export async function testReminder() {
  const sub = await subscription(false)
  if (!sub) return false
  try { return (await post('/api/push/test', { endpoint: sub.endpoint })).ok as boolean } catch { return false }
}

// On opening: keep the server in step (time zone, renewed push address), and switch the
// setting off if notifications aren't actually allowed, so Profil never shows a reminder that can't come.
export async function syncReminder() {
  const s = await getSettings()
  if (!s.onboarded || !s.reminder.on) return
  if (!pushGranted()) { await saveSettings({ reminder: { ...s.reminder, on: false } }); return }
  register(s.reminder.time).catch(() => {})
}

// After the day's review is finished
export async function reminderDone() {
  if (!pushGranted()) return
  try {
    const sub = await subscription(false)
    if (sub) await post('/api/push/done', { endpoint: sub.endpoint, doneUntil: await doneUntil() })
  } catch { /* the reminder may still come today, no harm */ }
}
