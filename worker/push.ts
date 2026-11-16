// Daily reminders: Gaston's server sends a notification to the phone at the chosen time,
// unless the day's review is already done. The only thing kept here is each phone's
// anonymous push address, its reminder time and time zone. No account, no words, no progress.

// ---------- small helpers ----------
const enc = new TextEncoder()
export const b64u = (buf: ArrayBuffer | Uint8Array) => {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  let s = ''
  for (const c of b) s += String.fromCharCode(c)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
export const unb64u = (s: string) => {
  const t = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4))
  return Uint8Array.from(t, c => c.charCodeAt(0))
}
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) { out.set(p, o); o += p.length }
  return out
}
async function hmac(key: Uint8Array, data: Uint8Array) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data))
}

// ---------- VAPID keys (made once, kept by the server) ----------
export type Vapid = { publicKey: string; privateJwk: JsonWebKey }
export async function makeVapid(): Promise<Vapid> {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair
  const raw = await crypto.subtle.exportKey('raw', kp.publicKey) as ArrayBuffer
  return { publicKey: b64u(raw), privateJwk: await crypto.subtle.exportKey('jwk', kp.privateKey) as JsonWebKey }
}
async function vapidHeader(endpoint: string, v: Vapid) {
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const body = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://gaston.mia-pellegrini.workers.dev' })))
  const key = await crypto.subtle.importKey('jwk', v.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${body}`))
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${v.publicKey}`
}

// ---------- message encryption (RFC 8291, aes128gcm) ----------
export async function encrypt(payload: string, p256dh: string, auth: string, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const uaPublic = unb64u(p256dh), authSecret = unb64u(auth)
  const local = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey) as ArrayBuffer)
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey } as EcdhKeyDeriveParams, local.privateKey, 256))
  const prkKey = await hmac(authSecret, shared)
  const ikm = await hmac(prkKey, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic, new Uint8Array([1])))
  const prk = await hmac(salt, ikm)
  const cek = (await hmac(prk, concat(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16)
  const nonce = (await hmac(prk, concat(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12)
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(enc.encode(payload), new Uint8Array([2]))))
  const rs = new Uint8Array([0, 0, 16, 0]) // record size 4096
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, cipher)
}

export type Sub = { endpoint: string; keys: { p256dh: string; auth: string } }
export async function sendPush(sub: Sub, message: object, v: Vapid) {
  const body = await encrypt(JSON.stringify(message), sub.keys.p256dh, sub.keys.auth)
  return fetch(sub.endpoint, {
    method: 'POST',
    headers: { Authorization: await vapidHeader(sub.endpoint, v), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '7200', Urgency: 'normal' },
    body,
  })
}

// ---------- time: next "20:00" in the phone's time zone ----------
function offsetMinutes(tz: string, at: number) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(at).map(p => [p.type, p.value]))
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second)
  return Math.round((asUtc - Math.floor(at / 1000) * 1000) / 60000)
}
export function nextAt(time: string, tz: string, now = Date.now()) {
  const [h, m] = time.split(':').map(Number)
  const off = offsetMinutes(tz, now)
  const local = new Date(now + off * 60000) // wall clock in tz, read with UTC getters
  let t = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), h, m) - off * 60000
  if (t <= now + 30000) t += 86400000
  return t - (offsetMinutes(tz, t) - off) * 60000 // daylight saving change in between
}

// ---------- the store: one small database for all of Gaston's phones ----------
type Row = { endpoint: string; p256dh: string; auth: string; time: string; tz: string; next_at: number; done_until: number }
const MESSAGES = [
  'Tes cartes t’attendent. Quelques minutes suffisent\u00a0!',
]

export class Reminders {
  sql: SqlStorage
  constructor(private ctx: DurableObjectState) {
    this.sql = ctx.storage.sql
    this.sql.exec(`CREATE TABLE IF NOT EXISTS subs (endpoint TEXT PRIMARY KEY, p256dh TEXT, auth TEXT, time TEXT, tz TEXT, next_at INTEGER, done_until INTEGER DEFAULT 0)`)
    this.sql.exec(`CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)`)
  }
  async vapid(): Promise<Vapid> {
    const row = this.sql.exec(`SELECT v FROM kv WHERE k = 'vapid'`).toArray()[0]
    if (row) return JSON.parse(row.v as string)
    const v = await makeVapid()
    this.sql.exec(`INSERT INTO kv (k, v) VALUES ('vapid', ?)`, JSON.stringify(v))
    return v
  }
  async schedule() {
    const row = this.sql.exec(`SELECT MIN(next_at) AS t FROM subs`).toArray()[0]
    if (row?.t) await this.ctx.storage.setAlarm(row.t as number)
    else await this.ctx.storage.deleteAlarm()
  }
  async send(r: Row, message: object) {
    const res = await sendPush({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, message, await this.vapid())
    if (res.status === 404 || res.status === 410) this.sql.exec(`DELETE FROM subs WHERE endpoint = ?`, r.endpoint)
    return res.status
  }
  async alarm() {
    const now = Date.now()
    const due = this.sql.exec(`SELECT * FROM subs WHERE next_at <= ?`, now + 30000).toArray() as unknown as Row[]
    for (const r of due) {
      if (now >= r.done_until) {
        try { await this.send(r, { title: 'Gaston', body: MESSAGES[Math.floor(Math.random() * MESSAGES.length)], url: '/' }) } catch { /* try again tomorrow */ }
      }
      this.sql.exec(`UPDATE subs SET next_at = ? WHERE endpoint = ?`, nextAt(r.time, r.tz, now), r.endpoint)
    }
    await this.schedule()
  }
  async fetch(req: Request) {
    const path = new URL(req.url).pathname
    if (path === '/api/push/key') return Response.json({ key: (await this.vapid()).publicKey })
    const b = await req.json() as { sub?: Sub; endpoint?: string; time?: string; tz?: string; doneUntil?: number }
    const endpoint = b.sub?.endpoint ?? b.endpoint
    if (!endpoint || !/^https:\/\//.test(endpoint)) return new Response('Bad request', { status: 400 })
    if (path === '/api/push/subscribe') {
      const { sub, time, tz } = b
      if (!sub?.keys?.p256dh || !sub.keys.auth || !/^\d\d:\d\d$/.test(time ?? '') || !tz) return new Response('Bad request', { status: 400 })
      try { new Intl.DateTimeFormat('en', { timeZone: tz }) } catch { return new Response('Bad time zone', { status: 400 }) }
      this.sql.exec(`INSERT INTO subs (endpoint, p256dh, auth, time, tz, next_at, done_until) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, time = excluded.time, tz = excluded.tz, next_at = excluded.next_at, done_until = excluded.done_until`,
        endpoint, sub.keys.p256dh, sub.keys.auth, time!, tz, nextAt(time!, tz), b.doneUntil ?? 0)
      await this.schedule()
      return Response.json({ ok: true })
    }
    if (path === '/api/push/unsubscribe') {
      this.sql.exec(`DELETE FROM subs WHERE endpoint = ?`, endpoint)
      await this.schedule()
      return Response.json({ ok: true })
    }
    if (path === '/api/push/done') {
      this.sql.exec(`UPDATE subs SET done_until = ? WHERE endpoint = ?`, b.doneUntil ?? 0, endpoint)
      return Response.json({ ok: true })
    }
    if (path === '/api/push/test') {
      const r = this.sql.exec(`SELECT * FROM subs WHERE endpoint = ?`, endpoint).toArray()[0] as unknown as Row | undefined
      if (!r) return new Response('Unknown phone', { status: 404 })
      let status = 0
      try { status = await this.send(r, { title: 'Gaston', body: `Les rappels marchent ! Prochain rappel à ${r.time.replace(':', 'h')}.`, url: '/' }) } catch { /* push service unreachable */ }
      return Response.json({ ok: status >= 200 && status < 300, status })
    }
    return new Response('Not found', { status: 404 })
  }
}
