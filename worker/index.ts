// Gaston's tiny server: serves the app, fetches news feeds for Actus, and sends daily reminders
// (browsers can't read other sites' feeds directly). Free on Cloudflare.
import { Reminders } from './push'
export { Reminders }

interface Env { ASSETS: { fetch: (req: Request) => Promise<Response> }; EXTRA_HOSTS?: string; REMINDERS: DurableObjectNamespace }

// Only these feeds can be fetched through Gaston (worker/feeds.ts)
import { SOURCE_DEFS, feedUrl } from './feeds'

// Articles can only be read from the same news sites
const SITES = SOURCE_DEFS.map(d => d.host)

// Reader view: keeps the article's paragraphs and subtitles, drops menus, "read also" boxes, comments, etc.
const SKIP = 'header, footer, nav, aside, figure, form, button, [class*="related"], [class*="newsletter"], [class*="share"], [class*="comment"], [class*="promo"], [class*="advert"], [class*="social"], [class*="paywall"], [class*="read-also"], [class*="lire-aussi"]'
const JUNK = /^(lire aussi|à lire aussi|abonnez-vous|inscrivez-vous|newsletter|publicité|partager|réagir|suivez-nous)/i

function articleBody(ld: string) {
  let best = ''
  const visit = (x: unknown) => {
    if (!x || typeof x !== 'object') return
    if (Array.isArray(x)) return x.forEach(visit)
    const o = x as Record<string, unknown>
    if (typeof o.articleBody === 'string' && o.articleBody.length > best.length) best = o.articleBody
    Object.values(o).forEach(visit)
  }
  for (const part of ld.split(/(?<=\})\s*(?=\{)/)) { try { visit(JSON.parse(part)) } catch { /* not JSON */ } }
  return best
}

async function readArticle(url: string) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', 'Accept-Language': 'fr-FR,fr' }, cf: { cacheTtl: 3600, cacheEverything: true } } as RequestInit)
  if (!r.ok) throw new Error(String(r.status))
  let skip = 0, inArticle = 0
  let image = '', ld = ''
  const blocks: { text: string; h: boolean; art: boolean }[] = []
  let cur: { text: string; h: boolean; art: boolean } | null = null
  const block = (h: boolean) => ({
    element(el: Element) {
      if (skip) return
      cur = { text: '', h, art: inArticle > 0 }
      const mine = cur
      el.onEndTag(() => { if (mine.text.trim()) blocks.push({ ...mine, text: mine.text.replace(/\s+/g, ' ').trim() }); if (cur === mine) cur = null })
    },
    text(t: Text) { if (cur && !skip) cur.text += t.text },
  })
  await new HTMLRewriter()
    .on('meta[property="og:image"]', { element(el) { image ||= el.getAttribute('content') ?? '' } })
    .on(SKIP, { element(el) { skip++; el.onEndTag(() => { skip-- }) } })
    .on('article, [itemprop="articleBody"]', { element(el) { inArticle++; el.onEndTag(() => { inArticle-- }) } })
    .on('script[type="application/ld+json"]', { text(t) { ld += t.text } })
    .on('p', block(false))
    .on('h2', block(true))
    .transform(r).arrayBuffer()
  const clean = (b: typeof blocks) => b.filter(x => !JUNK.test(x.text) && (x.h ? x.text.length > 3 : x.text.length >= 40))
  const inside = clean(blocks.filter(b => b.art))
  let chosen = inside.reduce((n, b) => n + b.text.length, 0) > 400 ? inside : clean(blocks).filter(b => !b.h)
  // many sites also put the whole text in their structured data: use it when it has more
  const body = articleBody(ld)
  if (body.length > chosen.reduce((n, b) => n + b.text.length, 0) * 1.3) chosen = body.split(/\n+/).map(t => t.trim()).filter(t => t.length > 1).map(t => ({ text: t, h: false, art: true }))
  return { image, blocks: chosen.slice(0, 80).map(b => ({ text: b.text.replace(/&nbsp;/g, ' ').replace(/&#039;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&'), h: b.h })) }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === '/api/rss') {
      const src = feedUrl(url.searchParams.get('src') ?? '', url.searchParams.get('topic'))
      if (!src) return new Response('Unknown feed', { status: 404 })
      try {
        const r = await fetch(src, { headers: { 'User-Agent': 'Gaston (personal French-learning app)' }, cf: { cacheTtl: 900, cacheEverything: true } } as RequestInit)
        if (!r.ok) return new Response('Feed unavailable', { status: 502 })
        return new Response(await r.text(), { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=600' } })
      } catch {
        return new Response('Feed unavailable', { status: 502 })
      }
    }
    if (url.pathname === '/api/article') {
      let target: URL
      try { target = new URL(url.searchParams.get('url') ?? '') } catch { return new Response('Bad url', { status: 400 }) }
      const hosts = [...SITES, ...(env.EXTRA_HOSTS ? env.EXTRA_HOSTS.split(',') : [])]
      if (!hosts.some(h => target.hostname === h || target.hostname.endsWith('.' + h))) return new Response('Site not allowed', { status: 403 })
      try {
        return Response.json(await readArticle(target.toString()), { headers: { 'Cache-Control': 'public, max-age=3600' } })
      } catch {
        return new Response('Article unavailable', { status: 502 })
      }
    }
    // daily reminders: one small store for all phones
    if (url.pathname.startsWith('/api/push/')) return env.REMINDERS.get(env.REMINDERS.idFromName('gaston')).fetch(request)
    return env.ASSETS.fetch(request)
  },
}
