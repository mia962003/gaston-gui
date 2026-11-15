import { db, getSettings } from './db'

// Actus: French news from public RSS feeds, fetched through Gaston's small server (worker/index.ts).
export interface Source { id: string; name: string; sub: string; letter: string; color: string; level: string }
export const SOURCES: Source[] = [
  { id: 'unjour', name: '1jour1actu', sub: 'L’actu expliquée simplement', letter: '1', color: '#1A8AA6', level: 'A2' },
  { id: 'franceinfo', name: 'franceinfo', sub: 'Actualité', letter: 'F', color: '#E5484D', level: 'B1' },
  { id: 'vingtminutes', name: '20 Minutes', sub: 'Actualité', letter: '2', color: '#141A33', level: 'B1' },
  { id: 'rfi', name: 'RFI', sub: 'Actualité du monde', letter: 'R', color: '#C2408E', level: 'B1' },
  { id: 'lemonde', name: 'Le Monde', sub: 'Actualité', letter: 'M', color: '#4A5375', level: 'B2' },
]

// Words that place an article in one of the onboarding themes (title, summary and the feed's own category)
const THEME_WORDS: Record<string, string[]> = {
  Sport: ['sport', 'match', 'ligue', 'championnat', 'tennis', 'rugby', 'cyclisme', 'tour de france', 'jo ', 'olympi', 'basket', 'marathon', 'formule 1'],
  Foot: ['foot', 'psg', 'ligue 1', 'om ', 'mbappé', 'ballon d', 'coupe du monde', 'bleus'],
  Culture: ['culture', 'exposition', 'musée', 'festival', 'théâtre', 'patrimoine'],
  Cinéma: ['cinéma', 'film', 'réalisat', 'acteur', 'actrice', 'cannes', 'césar', 'box-office'],
  Séries: ['série', 'netflix', 'saison', 'épisode'],
  Musique: ['musique', 'concert', 'album', 'chanteu', 'rappeu', 'rap ', 'eurovision'],
  Tech: ['tech', 'numérique', 'intelligence artificielle', ' ia ', 'smartphone', 'apple', 'google', 'application', 'internet', 'cyber'],
  'Jeux vidéo': ['jeu vidéo', 'jeux vidéo', 'nintendo', 'playstation', 'xbox', 'gaming'],
  Science: ['science', 'chercheu', 'étude', 'espace', 'nasa', 'climat', 'découverte', 'planète', 'astronom'],
  Santé: ['santé', 'médecin', 'hôpital', 'maladie', 'vaccin', 'virus', 'sommeil'],
  Cuisine: ['cuisine', 'recette', 'restaurant', 'chef ', 'gastronom', 'alimentation'],
  Voyage: ['voyage', 'tourisme', 'vacances', 'avion', 'train'],
  Mode: ['mode', 'défilé', 'fashion', 'vêtement'],
  Nature: ['nature', 'forêt', 'biodiversité', 'parc naturel', 'océan'],
  Écologie: ['écolog', 'climat', 'pollution', 'énergie', 'environnement', 'recyclage'],
  Animaux: ['animal', 'animaux', 'chien', 'chat ', 'oiseau', 'espèce'],
  Histoire: ['histoire', 'historique', 'guerre', 'archéolog', 'anniversaire de'],
  Politique: ['politique', 'gouvernement', 'président', 'élection', 'assemblée', 'ministre', 'sénat'],
  Économie: ['économie', 'prix', 'inflation', 'entreprise', 'emploi', 'salaire', 'bourse'],
  Actualité: [],
  Humour: ['humour', 'humoriste', 'insolite'],
  Littérature: ['livre', 'roman', 'écrivain', 'prix goncourt', 'librairie', 'littérat'],
  Art: [' art ', 'artiste', 'peintre', 'sculpt'],
  Photo: ['photo'],
  Design: ['design', 'architect'],
  Psychologie: ['psycholog', 'santé mentale', 'bien-être', 'stress'],
  Fête: ['fête', 'noël', 'nouvel an', 'carnaval'],
  Danse: ['danse', 'ballet', 'danseu'],
  Voitures: ['voiture', 'automobile', 'auto ', 'électrique', 'permis'],
}
export const ALL_THEMES = Object.keys(THEME_WORDS)

export interface Article { id: string; source: string; title: string; summary: string; link: string; date: string; image?: string; themes: string[] }

const strip = (html: string) => {
  const d = new DOMParser().parseFromString(html, 'text/html')
  return (d.body.textContent ?? '').replace(/\s+/g, ' ').trim()
}

function themesOf(text: string) {
  const t = ` ${text.toLowerCase()} `
  return ALL_THEMES.filter(th => THEME_WORDS[th].some(w => t.includes(w)))
}

async function fetchSource(s: Source): Promise<Article[]> {
  const r = await fetch(`/api/rss?src=${s.id}`)
  if (!r.ok) throw new Error(s.id)
  const xml = new DOMParser().parseFromString(await r.text(), 'application/xml')
  return [...xml.querySelectorAll('item')].slice(0, 25).map(it => {
    const get = (sel: string) => it.querySelector(sel)?.textContent?.trim() ?? ''
    const title = strip(get('title'))
    const summary = strip(get('description')).slice(0, 600)
    const cats = [...it.querySelectorAll('category')].map(c => c.textContent ?? '').join(' ')
    const media = it.getElementsByTagNameNS('*', 'content')[0]?.getAttribute('url') || it.getElementsByTagNameNS('*', 'thumbnail')[0]?.getAttribute('url')
    const encl = it.querySelector('enclosure[type^="image"]')?.getAttribute('url')
    const link = get('link')
    return { id: link || title, source: s.id, title, summary, link, date: new Date(get('pubDate') || Date.now()).toISOString(), image: media || encl || undefined, themes: themesOf(`${title} ${summary} ${cats}`) }
  }).filter(a => a.title)
}

export interface NewsPrefs { sources: string[]; themes: string[] } // empty themes = all themes
export async function getNewsPrefs(): Promise<NewsPrefs> {
  return { sources: SOURCES.filter(s => s.id !== 'lemonde').map(s => s.id), themes: [], ...((await db.kv.get('news'))?.value as Partial<NewsPrefs> | undefined) }
}
export const saveNewsPrefs = (p: NewsPrefs) => db.kv.put({ key: 'news', value: p })

// Articles from the chosen sources; the ones about his onboarding themes come first
export async function fetchNews(): Promise<Article[]> {
  const prefs = await getNewsPrefs()
  const likes = (await getSettings()).themes
  const lists = await Promise.allSettled(SOURCES.filter(s => prefs.sources.includes(s.id)).map(fetchSource))
  const all = lists.flatMap(r => (r.status === 'fulfilled' ? r.value : []))
  if (!all.length && lists.every(r => r.status === 'rejected')) throw new Error('offline')
  const recent = all.filter(a => Date.now() - new Date(a.date).getTime() < 3 * 86400_000)
  const score = (a: Article) => a.themes.filter(t => likes.includes(t)).length
  const sorted = recent.sort((a, b) => (score(b) > 0 ? 1 : 0) - (score(a) > 0 ? 1 : 0) || b.date.localeCompare(a.date))
  await db.kv.put({ key: 'newsCache', value: sorted })
  return sorted
}
export async function cachedNews(): Promise<Article[] | null> {
  return ((await db.kv.get('newsCache'))?.value as Article[] | undefined) ?? null
}
