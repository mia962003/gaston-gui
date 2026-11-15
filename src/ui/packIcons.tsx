import { Bookmark, Briefcase, Folder, Gauge, GraduationCap, HardHat, House, MessageSquareQuote, Palette, PawPrint, PersonStanding, Shirt, Smile, Sparkle, Stethoscope, Store, Trees, Trophy, Users, Utensils, WandSparkles, Zap, type LucideIcon } from 'lucide-react'

// Pack icons are stored by name in the database
export const PACK_ICONS: Record<string, LucideIcon> = {
  zap: Zap, sparkle: Sparkle, gauge: Gauge, quote: MessageSquareQuote, smile: Smile, paw: PawPrint, palette: Palette, shirt: Shirt,
  trees: Trees, store: Store, house: House, briefcase: Briefcase, school: GraduationCap, users: Users, body: PersonStanding,
  health: Stethoscope, wand: WandSparkles, utensils: Utensils, hardhat: HardHat, trophy: Trophy, bookmark: Bookmark, folder: Folder,
}

export const TONES = {
  purple: ['#EFEAFF', '#6B4FD8'], amber: ['#FFF1DC', '#B86A12'], teal: ['#E3F4F8', '#1A8AA6'], blue: ['#EEF3FF', '#19339E'],
  green: ['#E4F6EE', '#1F9D6B'], red: ['#FDEDEE', '#E5484D'], pink: ['#FCEBF5', '#C2408E'], grey: ['#EEF0F6', '#4A5375'],
} as const
export type Tone = keyof typeof TONES

export function PackIcon({ icon, tone, size = 40 }: { icon: string; tone: Tone; size?: number }) {
  const Icon = PACK_ICONS[icon] ?? Folder
  const [bg, fg] = TONES[tone] ?? TONES.blue
  return (
    <span style={{ width: size, height: size, borderRadius: size * .3, background: bg, color: fg, display: 'grid', placeItems: 'center', flex: 'none' }}>
      <Icon size={Math.round(size / 2)} />
    </span>
  )
}
