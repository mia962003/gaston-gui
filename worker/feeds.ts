// News sources and feeds, shared by Gaston's server (which fetches them) and the app (which asks for them).
// Each topic is a section of a news site, so an article's tag is its section: no guessing from words.

// Every source Gaston can read. `feed` is its main feed; `topic` tags all its articles when the
// whole source is about one subject. Full-text feeds give the whole article without visiting the site.
export interface SourceDef { id: string; name: string; sub: string; letter: string; color: string; level: string; feed: string; topic?: string; on: boolean; host: string }
export const SOURCE_DEFS: SourceDef[] = [
  { id: 'unjour', name: '1jour1actu', sub: 'L’actu expliquée simplement', letter: '1', color: '#1A8AA6', level: 'A2', feed: 'https://www.1jour1actu.com/feed/', on: true, host: '1jour1actu.com' },
  { id: 'franceinfo', name: 'franceinfo', sub: 'Actualité', letter: 'F', color: '#E5484D', level: 'B1', feed: 'https://www.francetvinfo.fr/titres.rss', on: true, host: 'francetvinfo.fr' },
  { id: 'vingtminutes', name: '20 Minutes', sub: 'Actualité', letter: '2', color: '#141A33', level: 'B1', feed: 'https://www.20minutes.fr/feeds/rss-une.xml', on: true, host: '20minutes.fr' },
  { id: 'france24', name: 'France 24', sub: 'Actualité du monde', letter: 'F', color: '#2B6CB0', level: 'B1', feed: 'https://www.france24.com/fr/rss', on: true, host: 'france24.com' },
  { id: 'rfi', name: 'RFI', sub: 'Actualité du monde', letter: 'R', color: '#C2408E', level: 'B1', feed: 'https://www.rfi.fr/fr/rss', on: true, host: 'rfi.fr' },
  { id: 'conversation', name: 'The Conversation', sub: 'Des chercheurs expliquent l’actu', letter: 'C', color: '#B5452F', level: 'B2', feed: 'https://theconversation.com/fr/articles.atom', on: true, host: 'theconversation.com' },
  { id: 'futura', name: 'Futura', sub: 'Sciences, espace, planète', letter: 'F', color: '#3E8E5E', level: 'B1', feed: 'https://www.futura-sciences.com/rss/actualites.xml', topic: 'Science', on: true, host: 'futura-sciences.com' },
  { id: 'cnrs', name: 'CNRS Le journal', sub: 'Physique, biologie, recherche', letter: 'C', color: '#24529E', level: 'B2', feed: 'https://lejournal.cnrs.fr/rss', topic: 'Science', on: true, host: 'lejournal.cnrs.fr' },
  { id: 'numerama', name: 'Numerama', sub: 'Tech, IA, sciences', letter: 'N', color: '#D9480F', level: 'B1', feed: 'https://www.numerama.com/feed/', topic: 'Tech', on: true, host: 'numerama.com' },
  { id: 'korben', name: 'Korben', sub: 'Tech et logiciels, ton familier', letter: 'K', color: '#5B4BB7', level: 'B1', feed: 'https://korben.info/feed', topic: 'Tech', on: true, host: 'korben.info' },
  { id: 'reporterre', name: 'Reporterre', sub: 'Écologie et nature', letter: 'R', color: '#4C8A2B', level: 'B1', feed: 'https://reporterre.net/spip.php?page=backend', topic: 'Planète', on: true, host: 'reporterre.net' },
  { id: 'notreplanete', name: 'notre-planete.info', sub: 'Nature, animaux, environnement', letter: 'N', color: '#2F855A', level: 'B1', feed: 'https://www.notre-planete.info/news/news.xml', topic: 'Planète', on: true, host: 'notre-planete.info' },
  { id: 'lequipe', name: 'L’Équipe', sub: 'Tous les sports', letter: 'É', color: '#C53030', level: 'B1', feed: 'https://www.lequipe.fr/rss/actu_rss.xml', topic: 'Sport', on: true, host: 'lequipe.fr' },
  { id: 'lemonde', name: 'Le Monde', sub: 'Actualité, beaucoup d’articles réservés aux abonnés', letter: 'M', color: '#4A5375', level: 'B2', feed: 'https://www.lemonde.fr/rss/une.xml', on: false, host: 'lemonde.fr' },
]

// topic -> section of franceinfo (francetvinfo.fr/<section>.rss) and of Le Monde (lemonde.fr/<section>/rss_full.xml)
export const TOPICS: Record<string, { franceinfo?: string; lemonde?: string }> = {
  Sport: { franceinfo: 'sports', lemonde: 'sport' },
  Foot: { franceinfo: 'sports/foot', lemonde: 'football' },
  Culture: { franceinfo: 'culture', lemonde: 'culture' },
  Cinéma: { franceinfo: 'culture/cinema', lemonde: 'cinema' },
  Musique: { franceinfo: 'culture/musique', lemonde: 'musiques' },
  Séries: { franceinfo: 'culture/series', lemonde: 'series' },
  Livres: { franceinfo: 'culture/livres', lemonde: 'livres' },
  Art: { franceinfo: 'culture/arts-expos', lemonde: 'arts' },
  Mode: { franceinfo: 'culture/mode', lemonde: 'm-mode' },
  Cuisine: { franceinfo: 'culture/gastronomie', lemonde: 'gastronomie' },
  Tech: { franceinfo: 'internet', lemonde: 'pixels' },
  'Jeux vidéo': { franceinfo: 'culture/jeux-video', lemonde: 'jeux-video' },
  Science: { franceinfo: 'sciences', lemonde: 'sciences' },
  Santé: { franceinfo: 'sante', lemonde: 'sante' },
  Planète: { franceinfo: 'environnement', lemonde: 'planete' },
  Animaux: { franceinfo: 'animaux' },
  Économie: { franceinfo: 'economie', lemonde: 'economie' },
  Politique: { franceinfo: 'politique', lemonde: 'politique' },
  Monde: { franceinfo: 'monde', lemonde: 'international' },
}

export function feedUrl(source: string, topic?: string | null) {
  if (!topic) return SOURCE_DEFS.find(d => d.id === source)?.feed
  const t = TOPICS[topic] as Record<string, string | undefined> | undefined
  const section = t?.[source]
  if (!section) return undefined
  return source === 'franceinfo' ? `https://www.francetvinfo.fr/${section}.rss` : `https://www.lemonde.fr/${section}/rss_full.xml`
}
