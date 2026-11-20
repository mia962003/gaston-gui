import { db } from './db'

// Posts come from the public Bluesky API: no login, no key, free.
// The account list is the list of accounts Mia follows; Guilherme can switch accounts off or remove them.
const API = 'https://public.api.bsky.app/xrpc/'
export const MIA = 'mimi963.bsky.social'

export interface Account { did: string; handle: string; name: string; avatar?: string; on: boolean }
export interface Quote { name: string; handle: string; text: string }
export interface Post {
  uri: string; did: string; handle: string; name: string; avatar?: string
  text: string; createdAt: string; replies: number
  images: string[]; quote?: Quote; link?: { title: string; uri: string }
}

async function get<T>(method: string, params: Record<string, string>): Promise<T> {
  const r = await fetch(API + method + '?' + new URLSearchParams(params))
  if (!r.ok) throw new Error(`${method} ${r.status}`)
  return r.json()
}

interface Lists { accounts: Account[]; removed: string[]; syncedAt?: number; replies: boolean }
export async function getLists(): Promise<Lists> {
  const v = (await db.kv.get('bsky'))?.value as Partial<Lists> | undefined
  return { accounts: [], removed: [], replies: false, ...v }
}
export async function saveLists(patch: Partial<Lists>) {
  await db.kv.put({ key: 'bsky', value: { ...(await getLists()), ...patch } })
}

// Synchroniser: refresh the list from Mia's follows. Accounts he removed stay removed; his switches are kept.
export async function syncAccounts() {
  const lists = await getLists()
  const known = new Map(lists.accounts.map(a => [a.did, a]))
  const out: Account[] = []
  let cursor: string | undefined
  do {
    const r = await get<{ follows: { did: string; handle: string; displayName?: string; avatar?: string }[]; cursor?: string }>(
      'app.bsky.graph.getFollows', { actor: MIA, limit: '100', ...(cursor ? { cursor } : {}) })
    for (const f of r.follows) {
      if (lists.removed.includes(f.did)) continue
      out.push({ did: f.did, handle: f.handle, name: f.displayName || f.handle, avatar: f.avatar, on: known.get(f.did)?.on ?? true })
    }
    cursor = r.cursor
  } while (cursor && out.length < 500)
  await saveLists({ accounts: out, syncedAt: Date.now() })
  return out
}

export async function removeAccount(did: string) {
  const l = await getLists()
  await saveLists({ accounts: l.accounts.filter(a => a.did !== did), removed: [...new Set([...l.removed, did])] })
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function toPost(p: any): Post {
  const e = p.embed ?? {}
  const images: string[] = (e.images ?? e.media?.images ?? []).map((i: any) => i.thumb).filter(Boolean)
  const rec = e.$type === 'app.bsky.embed.record#view' ? e.record : e.record?.record
  const quote = rec?.value?.text ? { name: rec.author?.displayName || rec.author?.handle, handle: rec.author?.handle, text: rec.value.text } : undefined
  const ext = e.external ?? e.media?.external
  return {
    uri: p.uri, did: p.author.did, handle: p.author.handle, name: p.author.displayName || p.author.handle, avatar: p.author.avatar,
    text: p.record?.text ?? '', createdAt: p.record?.createdAt ?? p.indexedAt, replies: p.replyCount ?? 0,
    images, quote, link: ext?.uri ? { title: ext.title || ext.uri, uri: ext.uri } : undefined,
  }
}
// The post's language tag is often just the app's language, so the words are checked too:
// a post is left out only when it has English in it and hardly any French (mixed posts stay).
const EN = new Set('the and is are was to of you your it its that this with for in my me be have has just not but what so they we he she do don\'t i\'m it\'s'.split(' '))
const FR = new Set('le la les et est un une des que qui je tu il elle on nous vous ils pas pour dans ce ça c\'est mais du de en au aux mon ma mes avec sur très fait trop'.split(' '))
function looksEnglish(text: string) {
  const words = text.toLowerCase().replace(/https?:\/\/\S+/g, '').replace(/[’]/g, "'").split(/[^\p{L}']+/u).filter(Boolean)
  let en = 0, fr = 0
  for (const w of words) { if (EN.has(w)) en++; if (FR.has(w)) fr++ }
  return en >= 2 && fr < 2
}
const french = (p: any) => (!p.record?.langs || p.record.langs.some((l: string) => l.startsWith('fr'))) && !looksEnglish(p.record?.text ?? '')

// A post that is only a link (no words of its own) has nothing to read: skip it.
// Posts with images or a quoted post still count.
function hasSomethingToRead(p: any) {
  const words = (p.record?.text ?? '').replace(/https?:\/\/\S+/g, '').replace(/\S+\.[a-z]{2,}\/\S*/gi, '').replace(/\S+\.(fr|com|org|net|io|be|ch|ca)\b/gi, '')
  if (/\p{L}{2,}/u.test(words)) return true
  const t: string = p.embed?.$type ?? ''
  return /images|video|record/.test(t)
}

// The feed: each account's own posts (no reposts), newest first. Replies only if he switched them on.
export async function fetchFeed(accounts: Account[], withReplies: boolean): Promise<Post[]> {
  const on = accounts.filter(a => a.on)
  const all: Post[] = []
  let i = 0
  const worker = async () => {
    while (i < on.length) {
      const a = on[i++]
      try {
        const r = await get<{ feed: any[] }>('app.bsky.feed.getAuthorFeed', { actor: a.did, limit: '25', filter: withReplies ? 'posts_with_replies' : 'posts_no_replies' })
        for (const item of r.feed) {
          if (item.reason) continue // a repost
          if (item.post.author.did !== a.did || !french(item.post)) continue
          if (!withReplies && item.post.record?.reply) continue
          if (hasSomethingToRead(item.post)) all.push(toPost(item.post))
        }
      } catch { /* one account failing doesn't stop the others */ }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker))
  const posts = all.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 200)
  await db.kv.put({ key: 'feedCache', value: { at: Date.now(), posts } })
  return posts
}

export async function cachedFeed(): Promise<Post[] | null> {
  return ((await db.kv.get('feedCache'))?.value as { posts: Post[] } | undefined)?.posts ?? null
}

// A post and its direct replies (one level, no deeper)
export async function fetchThread(uri: string): Promise<{ post: Post; replies: Post[] }> {
  const r = await get<{ thread: any }>('app.bsky.feed.getPostThread', { uri, depth: '1', parentHeight: '0' })
  const replies = (r.thread.replies ?? []).filter((x: any) => x.post).map((x: any) => toPost(x.post))
    .sort((a: Post, b: Post) => a.createdAt.localeCompare(b.createdAt))
  return { post: toPost(r.thread.post), replies }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// "2 h", "hier", "3 j"
export function ago(iso: string) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (min < 60) return `${Math.max(1, min)} min`
  const h = Math.round(min / 60)
  if (h < 24) return `${h} h`
  const d = Math.round(h / 24)
  return d === 1 ? 'hier' : `${d} j`
}

// "ines.bsky.social" -> "ines"; custom domains ("jean.fr") stay as they are
export const shortHandle = (h: string) => h.replace(/\.(bsky|eurosky)\.social$/i, '')
