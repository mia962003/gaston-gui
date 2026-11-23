import raw from './packs.json'
import type { Tone } from '../ui/packIcons'

export interface PackWord { fr: string; pos: string; pt: string; en: string; example?: string }
export interface GastonPack { id: string; name: string; description: string; words: PackWord[] }

// Gaston's packs, built from Packs-de-Gaston.xlsx (one tab per pack)
export const PACKS = raw as GastonPack[]
const byId = new Map(PACKS.map(p => [p.id, p]))
export const gastonPack = (id: string) => byId.get(id)

// The three big lists fill his own starter packs instead of making new ones
export const BOOSTS: { id: string; into: string; label: string }[] = [
  { id: '300-verbes', into: 'verbes', label: '300 verbes' },
  { id: '100-adjectifs', into: 'adjectifs', label: '100 adjectifs' },
  { id: '100-adverbes', into: 'adverbes', label: '100 adverbes' },
]
export const THEME_PACKS = PACKS.filter(p => !BOOSTS.some(b => b.id === p.id))

export const PACK_LOOK: Record<string, [string, Tone]> = {
  'emotions': ['smile', 'pink'], 'animaux': ['paw', 'green'], 'couleurs': ['palette', 'red'], 'vetements': ['shirt', 'blue'],
  'nature': ['trees', 'green'], 'lieux': ['store', 'amber'], 'maison': ['house', 'blue'], 'travail': ['briefcase', 'grey'],
  'ecole': ['school', 'purple'], 'famille': ['users', 'pink'], 'corps': ['body', 'teal'], 'sante': ['health', 'red'],
  'fantastique': ['wand', 'purple'], 'a-table': ['utensils', 'amber'], 'metiers': ['hardhat', 'grey'],
  '300-verbes': ['zap', 'purple'], '100-adjectifs': ['sparkle', 'amber'], '100-adverbes': ['gauge', 'teal'],
}
export const lookOf = (id: string): [string, Tone] => PACK_LOOK[id] ?? ['folder', 'blue']
