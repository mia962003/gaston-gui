import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ChevronLeft, Check, Volume2, X, type LucideIcon } from 'lucide-react'
import croissant from '../assets/croissant.svg'
import { useSettings } from '../db'
import { lookup, say } from '../dict'

type BtnKind = 'primary' | 'secondary' | 'disabled' | 'danger' | 'ghost'

export function Btn({ children, kind = 'primary', icon: Icon, onClick, style, disabled }: {
  children: ReactNode; kind?: BtnKind; icon?: LucideIcon; onClick?: () => void; style?: CSSProperties; disabled?: boolean
}) {
  const off = disabled || kind === 'disabled'
  return (
    <button type="button" className={`btn ${off ? 'disabled' : kind}`} disabled={off} onClick={onClick} style={style}>
      {Icon && <Icon size={20} style={{ flex: 'none' }} />}<span className="btn-label">{children}</span>
    </button>
  )
}

// A button label with a word in it ("Ajouter « … » à la main"): the word is what shortens, the rest always shows
export function Quoted({ before, word, after }: { before: string; word: string; after: string }) {
  return (
    <span style={{ display: 'flex', minWidth: 0 }}>
      <span style={{ flex: 'none', whiteSpace: 'pre' }}>{before}</span>
      <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{word}</span>
      <span style={{ flex: 'none', whiteSpace: 'pre' }}>{after}</span>
    </span>
  )
}

export function RoundBtn({ label, icon: Icon, onClick, variant }: { label: string; icon: LucideIcon; onClick?: () => void; variant?: 'soft' | 'grey' }) {
  return <button type="button" aria-label={label} className={`round ${variant ?? ''}`} onClick={onClick}><Icon size={20} /></button>
}

export function Card({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div className="card" style={style}>{children}</div>
}

export function TabHeader({ title, sub }: { title: string; sub?: string }) {
  return (
    <header style={{ marginBottom: 24, paddingTop: 14 }}>
      <h1 className="h1">{title}</h1>
      {sub && <p className="muted" style={{ marginTop: 4 }}>{sub}</p>}
    </header>
  )
}

// Header of a page you can go back from: scrolls away while reading, slides back
// (over a soft blur) as soon as you scroll up a bit.
export function RevealHeader({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'rest' | 'up' | 'away'>('rest')
  useEffect(() => {
    const layer = ref.current?.closest('.layer')
    if (!layer) return
    let last = layer.scrollTop
    const onScroll = () => {
      const y = layer.scrollTop, h = ref.current?.offsetHeight ?? 80
      if (y <= 4) setState('rest')
      else if (y < last - 6) setState('up')
      else if (y > last + 6 && y > h) setState('away')
      if (Math.abs(y - last) > 6 || y <= 4) last = y
    }
    layer.addEventListener('scroll', onScroll, { passive: true })
    return () => layer.removeEventListener('scroll', onScroll)
  }, [])
  return <div ref={ref} className={`subhead subhead-${state}`}>{children}</div>
}

export function SubHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <RevealHeader>
      <header style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <RoundBtn label="Retour" icon={ChevronLeft} onClick={onBack} />
        <h2 className="title" style={{ fontSize: 18, flex: 1, textAlign: 'center' }}>{title}</h2>
        <span style={{ width: 44, flex: 'none' }} />
      </header>
    </RevealHeader>
  )
}

export function Lang({ l }: { l: 'PT' | 'EN' }) {
  return <span style={{ height: 20, padding: '0 6px', borderRadius: 4, background: 'var(--grey)', color: 'var(--muted)', fontSize: 11, fontWeight: 700, letterSpacing: '.4px', display: 'inline-flex', alignItems: 'center', flex: 'none' }}>{l}</span>
}

// Shows Portuguese then English, or only one of them if he chose so in Profil
export function Translations({ pt, en, size = 17, ptNode, enNode }: { pt: string; en: string; size?: number; ptNode?: ReactNode; enNode?: ReactNode }) {
  const show = useSettings()?.translations ?? 'both'
  if (show === 'pt' && pt) en = ''
  if (show === 'en' && en) pt = ''
  // text always left-aligned; the PT/EN label sits on the first line, even when the text wraps
  const lh = Math.round(size * 1.25)
  const row = (l: 'PT' | 'EN', t: ReactNode, mt: number) => (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginTop: mt, fontSize: size, lineHeight: `${lh}px`, fontWeight: 500 }}>
      <span style={{ marginTop: Math.max(0, (lh - 20) / 2), display: 'flex' }}><Lang l={l} /></span><span style={{ textAlign: 'left' }}>{t}</span>
    </div>
  )
  return <>{pt && row('PT', ptNode ?? pt, 0)}{en && row('EN', enNode ?? en, pt ? 6 : 0)}</>
}

export function Pos({ children, size = 15 }: { children: ReactNode; size?: number }) {
  return <span style={{ fontSize: size, color: 'var(--muted)', fontStyle: 'italic' }}>{children}</span>
}

// Plays the word's real recording (Wiktionary) when there is one, found ahead of the tap so it starts at once
export function SpeakBtn({ text, audio }: { text: string; audio?: string }) {
  const [found, setFound] = useState<string | undefined>(audio)
  useEffect(() => {
    if (audio) { setFound(audio); return }
    let live = true
    setFound(undefined)
    lookup(text).then(hs => { if (live) setFound(hs.find(h => !h.form && h.lemma.a)?.lemma.a) }).catch(() => {})
    return () => { live = false }
  }, [text, audio])
  return <RoundBtn label="Écouter" icon={Volume2} variant="soft" onClick={() => say(text, found)} />
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      style={{ width: 46, height: 28, borderRadius: 999, background: on ? 'var(--blue)' : '#D6DCEB', position: 'relative', flex: 'none', transition: 'background .2s' }}>
      <span style={{ position: 'absolute', top: 3, left: on ? 21 : 3, width: 22, height: 22, borderRadius: 999, background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,.2)', transition: 'left .2s var(--ease)' }} />
    </button>
  )
}

export function CloseBtn({ onClick }: { onClick: () => void }) {
  return <RoundBtn label="Fermer" icon={X} variant="grey" onClick={onClick} />
}

/* streak: the week runs Monday to Sunday */
export function Week({ done, todayIndex, size = 34, celebrate }: { done: boolean[]; todayIndex: number; size?: number; celebrate?: boolean }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 4 }}>
      {'LMMJVSD'.split('').map((d, i) => {
        const base: CSSProperties = { width: size, height: size, borderRadius: 999, display: 'grid', placeItems: 'center' }
        let dot
        if (done[i] && i === todayIndex) dot = <span className={celebrate ? 'fin-d' : undefined} style={{ ...base, position: 'relative', background: 'var(--blue)', color: '#fff' }}><Check size={16} /></span>
        else if (done[i]) dot = <span style={{ ...base, background: '#D6E1FF', color: 'var(--navy)' }}><Check size={16} /></span>
        else if (i === todayIndex) dot = <span style={{ ...base, background: '#fff', boxShadow: 'inset 0 0 0 2px var(--blue)' }} />
        else dot = <span style={{ ...base, background: 'var(--t50)' }} />
        return (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--muted)', fontWeight: 500 }}>
            {dot}<span style={i === todayIndex ? { color: 'var(--ink)', fontWeight: 600 } : undefined}>{d}</span>
          </div>
        )
      })}
    </div>
  )
}

export function StreakCard({ streak, week, todayIndex, style, celebrate }: { streak: number; week: boolean[]; todayIndex: number; style?: CSSProperties; celebrate?: boolean }) {
  const title = streak === 0 ? 'Ta série commence' : `${streak} jour${streak > 1 ? 's' : ''} d'affilée`
  return (
    <Card style={style}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
        <img src={croissant} alt="" style={{ width: 36 }} /><h2 className="h2">{title}</h2>
      </div>
      <Week done={week} todayIndex={todayIndex} celebrate={celebrate} />
    </Card>
  )
}

export function RadioDot({ on }: { on: boolean }) {
  return <span className={`rd ${on ? 'on' : ''}`} aria-hidden="true" />
}

export function CheckBox({ on }: { on: boolean }) {
  return (
    <span className={`ck ${on ? 'on' : ''}`} aria-hidden="true">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
    </span>
  )
}
