// News feeds, shared by Gaston's server (which fetches them) and the app (which asks for them).
// Each topic is a section of a news site, so an article's tag is its section: no guessing from words.

export const GENERAL: Record<string, string> = {
  franceinfo: 'https://www.francetvinfo.fr/titres.rss',
  vingtminutes: 'https://www.20minutes.fr/feeds/rss-une.xml',
  lemonde: 'https://www.lemonde.fr/rss/une.xml',
  rfi: 'https://www.rfi.fr/fr/rss',
  unjour: 'https://www.1jour1actu.com/feed/',
}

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
  if (!topic) return GENERAL[source]
  const t = TOPICS[topic] as Record<string, string | undefined> | undefined
  const section = t?.[source]
  if (!section) return undefined
  return source === 'franceinfo' ? `https://www.francetvinfo.fr/${section}.rss` : `https://www.lemonde.fr/${section}/rss_full.xml`
}
