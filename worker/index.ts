// Gaston's tiny server: serves the app, and fetches news feeds for Actus
// (browsers can't read other sites' feeds directly). Free on Cloudflare.
interface Env { ASSETS: { fetch: (req: Request) => Promise<Response> } }

// Only these feeds can be fetched through Gaston
export const FEEDS: Record<string, string> = {
  franceinfo: 'https://www.francetvinfo.fr/titres.rss',
  vingtminutes: 'https://www.20minutes.fr/feeds/rss-une.xml',
  lemonde: 'https://www.lemonde.fr/rss/une.xml',
  rfi: 'https://www.rfi.fr/fr/rss',
  unjour: 'https://www.1jour1actu.com/feed/',
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === '/api/rss') {
      const src = FEEDS[url.searchParams.get('src') ?? '']
      if (!src) return new Response('Unknown feed', { status: 404 })
      try {
        const r = await fetch(src, { headers: { 'User-Agent': 'Gaston (personal French-learning app)' }, cf: { cacheTtl: 900, cacheEverything: true } } as RequestInit)
        if (!r.ok) return new Response('Feed unavailable', { status: 502 })
        return new Response(await r.text(), { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=600' } })
      } catch {
        return new Response('Feed unavailable', { status: 502 })
      }
    }
    return env.ASSETS.fetch(request)
  },
}
