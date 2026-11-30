import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, ArrowRight, ArrowUp, CircleAlert, CircleCheck, CircleX, Keyboard, RotateCcw, Shuffle, SlidersHorizontal, X } from 'lucide-react'
import { blankOut } from '../blank'
import { FicheMot } from '../sheets/WordSheets'
import type { Grade } from 'ts-fsrs'
import { db, saveSettings, translationLabel, useSettings, type Settings, type Word } from '../db'
import { dayKey } from '../dates'
import { SheetFrame, useNav } from '../nav'
import { Btn, Pos, RadioDot, RoundBtn, SpeakBtn, Switch, Translations } from '../ui/kit'
import { Tag } from '../ui/Tag'
import { RATINGS, check, checkFrench, interval, preview, type Verdict } from '../srs'
import { reminderDone } from '../reminders'
import { meansWord, translationsOf } from '../dict'
import { todayQueue } from '../queue'

const P = 'perspective(1400px)'
const CARD_SHADOW = '0 8px 24px rgba(25,51,158,.1)'
const LIFT_SHADOW = '0 24px 48px rgba(25,51,158,.22)'
const MAX_REPEATS = 3

export interface SessionResult { counts: Record<number, number>; practice: boolean; finishedDay: boolean; packId?: string }

// Takes cards from each pack in turn (verbs, animals, verbs, animals…), keeping each pack's own order
function alternatePacks(words: Word[]): Word[] {
  const groups = new Map<string, Word[]>()
  for (const w of words) { const k = w.packId ?? ''; if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(w) }
  const lists = [...groups.values()], out: Word[] = []
  for (let i = 0; out.length < words.length; i++) for (const l of lists) if (l[i]) out.push(l[i])
  return out
}

// Builds today's cards: due reviews first, then new words up to the daily limit,
// alternating between packs inside each group.
// Reviewing one pack takes all its words: due ones first, then new ones, then the rest
// (reviewed early). Answers count like in the daily review.
async function buildSession(packId?: string): Promise<number[]> {
  const words = await db.words.toArray()
  const now = Date.now()
  if (packId) {
    const pool = words.filter(w => w.packId === packId)
    const due = pool.filter(w => w.srs && w.due <= now).sort((a, b) => a.due - b.due)
    const fresh = pool.filter(w => !w.srs).sort((a, b) => b.createdAt - a.createdAt)
    const later = pool.filter(w => w.srs && w.due > now).sort((a, b) => a.due - b.due)
    return [...due, ...fresh, ...later].map(w => w.id!)
  }
  const q = await todayQueue()
  const reviews = alternatePacks(words.filter(w => w.srs && w.due <= now).sort((a, b) => a.due - b.due).slice(0, q.reviews))
  const fresh = alternatePacks(words.filter(w => !w.srs).sort((a, b) => b.createdAt - a.createdAt)).slice(0, q.newLeft)
  return [...reviews, ...fresh].map(w => w.id!)
}

function Header({ n, total, onQuit, onMode }: { n: number; total: number; onQuit: () => void; onMode: () => void }) {
  return (
    <header style={{ display: 'grid', gridTemplateColumns: '44px 1fr 44px', alignItems: 'center', marginBottom: 20 }}>
      <RoundBtn label="Quitter" icon={X} onClick={onQuit} />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
        <div style={{ width: 120, height: 6, borderRadius: 999, background: 'var(--t100)', overflow: 'hidden' }}>
          <i style={{ display: 'block', height: '100%', width: `${(n / Math.max(total, 1)) * 100}%`, background: 'var(--navy)', borderRadius: 999, transition: 'width .5s var(--ease)' }} />
        </div>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted)', fontVariantNumeric: 'tabular-nums' }}>{n}/{total}</span>
      </div>
      <button type="button" aria-label="Mode de révision" onClick={onMode} className="round" style={{ background: '#E8EEFF', color: 'var(--navy)', boxShadow: 'none' }}><SlidersHorizontal size={20} /></button>
    </header>
  )
}

function Tags({ w, packName }: { w: Word; packName?: string }) {
  if (w.srs && !packName) return null
  return (
    <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginBottom: 12 }}>
      {!w.srs && <Tag kind="new">Nouveau</Tag>}{packName && <Tag>{packName}</Tag>}
    </div>
  )
}

// hide: the card's word is blanked out (reverse cards), and the sentence isn't shown if the word can't be found
function Example({ text, hide }: { text?: string; hide?: string }) {
  if (!text) return null
  const parts = hide ? blankOut(text, hide) : [text]
  if (!parts) return null
  return (
    <div style={{ background: 'var(--bg)', borderRadius: 14, padding: '10px 14px', fontSize: 15, color: 'var(--ink2)', textAlign: 'left' }}>
      {parts.map((p, k) => typeof p === 'string' ? p : <span key={k} aria-label="mot caché" style={{ display: 'inline-block', width: '2.6em', borderBottom: '2px solid var(--ink2)', transform: 'translateY(-3px)' }} />)}
    </div>
  )
}

function VerdictPill({ verdict, typed }: { verdict: Verdict; typed: string }) {
  const [c, bg, Icon, title] = {
    ok: ['#1F9D6B', '#E4F6EE', CircleCheck, 'Exact.'],
    near: ['#B86A12', '#FFF1DC', CircleAlert, 'Presque.'],
    bad: ['var(--red)', 'var(--red-bg)', CircleX, 'Dommage…'],
  }[verdict] as [string, string, typeof CircleCheck, string]
  return (
    <div className="pop" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: bg, borderRadius: 999, padding: '8px 14px 8px 10px', marginTop: 22, fontSize: 14, color: 'var(--ink2)' }}>
      <Icon size={18} color={c} />
      <span><b style={{ color: c }}>{title}</b> {typed ? <>Tu as écrit «&nbsp;{typed}&nbsp;».</> : 'Voilà la réponse.'}</span>
    </div>
  )
}

// In "Presque", the letters he got wrong are highlighted in the right answer
function highlight(text: string, closest: string, typed: string): ReactNode {
  const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const parts = text.split(/(,\s*)/)
  return parts.map((part, i) => {
    if (fold(part).trim() !== closest) return part
    const a = fold(part), b = fold(typed)
    const L = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0))
    for (let x = a.length - 1; x >= 0; x--) for (let y = b.length - 1; y >= 0; y--)
      L[x][y] = a[x] === b[y] ? L[x + 1][y + 1] + 1 : Math.max(L[x + 1][y], L[x][y + 1])
    const keep = new Set<number>()
    for (let x = 0, y = 0; x < a.length && y < b.length;) {
      if (a[x] === b[y]) { keep.add(x); x++; y++ } else if (L[x + 1][y] >= L[x][y + 1]) x++; else y++
    }
    return <span key={i}>{[...part].map((ch, k) => keep.has(k) || ch === ' ' ? ch
      : <span key={k} style={{ background: '#FFF1DC', color: '#B86A12', borderRadius: 4, padding: '0 2px' }}>{ch}</span>)}</span>
  })
}

function ModeSheet({ onApply }: { onApply: () => void }) {
  const s = useSettings()
  const [mode, setMode] = useState<Settings['reviewMode'] | null>(null)
  const [dir, setDir] = useState<Settings['direction'] | null>(null)
  const [tol, setTol] = useState<boolean | null>(null)
  if (!s) return null
  const m = mode ?? s.reviewMode, d = dir ?? s.direction, t = tol ?? s.tolerateTypos
  const lang = translationLabel(s.translations)
  const opt = <V extends string>(on: boolean, set: () => void, Icon: typeof Keyboard, title: string, key: V) => (
    <button key={key} type="button" role="radio" aria-checked={on} onClick={set}
      style={{ width: '100%', marginTop: 8, borderRadius: 16, padding: '10px 14px 10px 10px', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', transition: 'background .2s, box-shadow .2s',
        background: on ? 'var(--t50)' : '#fff', boxShadow: on ? 'inset 0 0 0 2px var(--blue)' : 'inset 0 0 0 1px var(--line)' }}>
      <span style={{ width: 36, height: 36, borderRadius: 10, background: on ? 'var(--t100)' : 'var(--t50)', color: 'var(--navy)', display: 'grid', placeItems: 'center', flex: 'none' }}><Icon size={20} /></span>
      <b style={{ flex: 1, fontWeight: 600 }}>{title}</b>
      <RadioDot on={on} />
    </button>
  )
  return (
    <SheetFrame title="Comment tu révises ?" footer={<Btn onClick={async () => { await saveSettings({ reviewMode: m, direction: d, tolerateTypos: t }); onApply() }}>Appliquer</Btn>}>
      <h3 style={{ fontSize: 17, fontWeight: 700, marginTop: -8 }}>Sens</h3>
      <div role="radiogroup">
        {opt(d === 'from-fr', () => setDir('from-fr'), ArrowRight, `Français → ${lang}`, 'from')}
        {opt(d === 'to-fr', () => setDir('to-fr'), ArrowLeft, `${lang} → Français`, 'to')}
        {opt(d === 'mix', () => setDir('mix'), Shuffle, 'Mélanger', 'mixdir')}
      </div>
      <h3 style={{ fontSize: 17, fontWeight: 700, marginTop: 20 }}>Mode</h3>
      <div role="radiogroup">
        {opt(m === 'flip', () => setMode('flip'), RotateCcw, 'Retourner la carte', 'flip')}
        {opt(m === 'write', () => setMode('write'), Keyboard, 'Écrire la réponse', 'write')}
        {opt(m === 'mix', () => setMode('mix'), Shuffle, 'Mélanger', 'mix')}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 20 }}>
        <b style={{ flex: 1, fontWeight: 600 }}>Tolérer les fautes de frappe</b>
        <Switch label="Tolérer les fautes de frappe" on={t} onChange={setTol} />
      </div>
    </SheetFrame>
  )
}

export function Revision({ packId }: { packId?: string }) {
  const nav = useNav()
  const settings = useSettings()
  const practice = !!packId // a single pack: same scheduling, ends back on the pack
  const [queue, setQueue] = useState<number[] | null>(null)
  const [i, setI] = useState(0)
  const [side, setSide] = useState<'front' | 'back'>('front')
  const [typed, setTyped] = useState('')
  const [result, setResult] = useState<{ verdict: Verdict; closest: string } | null>(null)
  const [picked, setPicked] = useState<Grade | null>(null)
  const counts = useRef<Record<number, number>>({ 1: 0, 2: 0, 3: 0, 4: 0 })
  const repeats = useRef<Record<number, number>>({})
  const cardRef = useRef<HTMLDivElement>(null)
  const belowRef = useRef<HTMLDivElement>(null)
  const busy = useRef(false)

  useEffect(() => { buildSession(packId).then(setQueue) }, [packId])
  const id = queue?.[i]
  const w = useLiveQuery(async () => (id ? (await db.words.get(id)) ?? null : null), [id]) // null: deleted from its sheet mid-review
  useEffect(() => { if (w === null && id && queue) { setQueue(queue.filter(x => x !== id)); setSide('front') } }, [w]) // eslint-disable-line react-hooks/exhaustive-deps
  // hold the card ~0.6 s: the word's sheet (edit, pack, delete) comes up, and the card doesn't flip
  const hold = useRef<{ t?: number; x: number; y: number; fired: boolean }>({ x: 0, y: 0, fired: false })
  const holdStart = (e: React.PointerEvent) => {
    hold.current = { x: e.clientX, y: e.clientY, fired: false, t: window.setTimeout(() => { hold.current.fired = true; navigator.vibrate?.(10); if (id) nav.openSheet(<FicheMot id={id} />) }, 600) }
  }
  const holdMove = (e: React.PointerEvent) => { if (Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > 10) clearTimeout(hold.current.t) }
  const holdEnd = () => clearTimeout(hold.current.t)
  // the dictionary's other meanings for this card, ready before he answers
  const more = useRef<Record<number, string[]>>({})
  useEffect(() => { if (w?.id && !more.current[w.id]) translationsOf(w.fr).then(t => { more.current[w.id!] = t }) }, [w?.id, w?.fr])
  const pack = useLiveQuery(() => (w?.packId ? db.packs.get(w.packId) : undefined), [w?.packId])
  // Mélanger: new words are turned over, words he has already reviewed are written
  const write = settings?.reviewMode === 'write' || (settings?.reviewMode === 'mix' && !!w?.srs)
  // Sens Mélanger: a new word is always shown in French first; a word already reviewed goes either way (50/50)
  const coin = useMemo(() => Math.random() < .5, [id, i]) // eslint-disable-line react-hooks/exhaustive-deps
  const reverse = settings?.direction === 'to-fr' || (settings?.direction === 'mix' && !!w?.srs && coin)
  const now = useMemo(() => new Date(), [id, side])
  const next = useMemo(() => (w && settings ? preview(w, settings.rhythm, now) : null), [w, settings, now])

  // nothing to review (e.g. opened twice): go back
  useEffect(() => { if (queue && queue.length === 0) nav.pop() }, [queue, nav])
  if (!queue || !settings || !w || !next) return <main className="page" />

  const flip = async () => {
    if (busy.current || side === 'back') return
    busy.current = true
    const a = cardRef.current, below = belowRef.current
    ;(document.activeElement as HTMLElement | null)?.blur()
    // one continuous turn: the first half speeds up, the face swaps at 90° in the same frame,
    // and the second half carries on at the same speed before settling
    below?.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(10px)' }], { duration: 260, fill: 'forwards' })
    await a?.animate([{ transform: `${P} rotateY(0) scale(1)`, boxShadow: CARD_SHADOW }, { transform: `${P} rotateY(90deg) scale(1.06)`, boxShadow: LIFT_SHADOW }], { duration: 230, easing: 'cubic-bezier(.45,0,.85,.55)', fill: 'forwards' }).finished
    flushSync(() => setSide('back'))
    {
      cardRef.current?.getAnimations().forEach(x => x.cancel())
      cardRef.current?.animate([{ transform: `${P} rotateY(-90deg) scale(1.06)`, boxShadow: LIFT_SHADOW }, { transform: `${P} rotateY(0) scale(1)`, boxShadow: CARD_SHADOW }], { duration: 380, easing: 'cubic-bezier(.12,.59,.25,1)' }) // starts at the speed the first half ended at
      const rest = belowRef.current ? [...belowRef.current.children] as HTMLElement[] : []
      belowRef.current?.getAnimations().forEach(x => x.cancel())
      // the answers come right in: a quick fade as the card lands, no waiting
      rest.forEach((n, k) => n.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 180, delay: k * 30, easing: 'ease-out', fill: 'backwards' }))
      busy.current = false
    }
  }

  const submit = async (answer: string) => {
    let r = reverse ? checkFrench(answer, w, settings.tolerateTypos) : check(answer, w, settings.tolerateTypos, more.current[w.id!] ?? [])
    // not on the card: does the dictionary give this French word for what he typed? ("boca" -> gueule)
    if (!reverse && r.verdict !== 'ok' && await meansWord(answer, w.fr)) r = { verdict: 'ok', closest: answer.trim() }
    setTyped(answer.trim()); setResult(r)
    setPicked(r.verdict === 'ok' ? 3 : r.verdict === 'near' ? 2 : 1)
    flip()
  }

  const rate = async (g: Grade) => {
    if (busy.current) return
    busy.current = true
    counts.current[g]++
    let q = queue
    const card = next[g]
    {
      const wasNew = !w.srs
      await db.transaction('rw', db.words, db.days, async () => {
        await db.words.update(w.id!, { srs: card, due: card.due.getTime() })
        const k = dayKey()
        const d = (await db.days.get(k)) ?? { date: k, reviewed: 0, done: false, newSeen: 0 }
        await db.days.put({ ...d, reviewed: d.reviewed + 1, newSeen: (d.newSeen ?? 0) + (wasNew ? 1 : 0) })
      })
      // cards due again within the hour come back at the end of this session
      const r = repeats.current[w.id!] ?? 0
      if (card.due.getTime() - Date.now() < 3600_000 && r < MAX_REPEATS) {
        repeats.current[w.id!] = r + 1
        q = [...queue, w.id!]; setQueue(q)
      }
    }
    if (i + 1 >= q.length) {
      let finishedDay = false
      {
        const left = await todayQueue()
        const k = dayKey()
        const d = await db.days.get(k)
        if (left.total === 0 && d) { await db.days.put({ ...d, done: true }); finishedDay = !d.done; reminderDone() }
      }
      busy.current = false
      const res: SessionResult = { counts: { ...counts.current }, practice, finishedDay, packId }
      nav.replace('FinDeSession', { res })
      return
    }
    setI(i + 1); setSide('front'); setTyped(''); setResult(null); setPicked(null)
    busy.current = false
  }

  const quit = async () => {
    {
      // a session stopped halfway still counts as done if nothing is left for today
      const left = await todayQueue(); const d = await db.days.get(dayKey())
      if (left.total === 0 && d && !d.done) { await db.days.put({ ...d, done: true }); reminderDone() }
    }
    nav.pop()
  }

  // long translations get smaller so they stay on one or two lines
  const longest = Math.max((w.pt || '').length, (w.en || '').length)
  const tSize = (big: number) => longest > 28 ? big - 8 : longest > 18 ? big - 4 : big
  const front = reverse ? (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
      <Tags w={w} packName={pack?.name} />
      <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-start' }}><Translations pt={w.pt} en={w.en} size={tSize(write ? 26 : 30)} /></div>
      {w.pos && <div style={{ marginTop: 10 }}><Pos>{w.pos}</Pos></div>}
    </div>
  ) : (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
      <Tags w={w} packName={pack?.name} />
      <div className="title" style={{ fontSize: write ? 34 : 36, lineHeight: 1.2 }}>{w.fr}</div>
      {w.pos && <div style={{ marginTop: 4 }}><Pos>{w.pos}</Pos></div>}
      <div style={{ marginTop: write ? 14 : 16 }} onClick={e => e.stopPropagation()}><SpeakBtn text={w.fr} /></div>
    </div>
  )
  const back = reverse ? (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
      <Tags w={w} packName={pack?.name} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div className="title" style={{ fontSize: 28, lineHeight: 1.2, color: result?.verdict === 'ok' ? '#1F9D6B' : undefined }}>
          {result?.verdict === 'near' ? highlight(w.fr, result.closest, typed) : w.fr}
        </div>
        <span onClick={e => e.stopPropagation()}><SpeakBtn text={w.fr} /></span>
      </div>
      {w.pos && <div style={{ marginTop: 4 }}><Pos>{w.pos}</Pos></div>}
      <p style={{ fontSize: 15, color: 'var(--muted)', marginTop: 12 }}>{[w.pt, w.en].filter(Boolean).join(' · ')}</p>
      {result && <VerdictPill verdict={result.verdict} typed={typed} />}
    </div>
  ) : (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
      <Tags w={w} packName={pack?.name} />
      <p style={{ fontSize: 18, color: 'var(--muted)', marginBottom: 16 }}>{w.fr} {w.pos && <Pos>{w.pos}</Pos>}</p>
      <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-start' }}>
        <Translations pt={w.pt} en={w.en} size={tSize(30)}
          ptNode={result?.verdict === 'near' ? highlight(w.pt, result.closest, typed) : result?.verdict === 'ok' ? okMark(w.pt, result.closest) : undefined}
          enNode={result?.verdict === 'near' ? highlight(w.en, result.closest, typed) : result?.verdict === 'ok' ? okMark(w.en, result.closest) : undefined} />
      </div>
      {result && <VerdictPill verdict={result.verdict} typed={typed} />}
    </div>
  )

  const ratings = (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 10 }}>
      {RATINGS.map(r => {
        const on = picked === r.grade
        return (
          <button key={r.grade} type="button" onClick={() => (write ? setPicked(r.grade) : rate(r.grade))}
            style={{ background: '#fff', borderRadius: 16, boxShadow: on ? `inset 0 0 0 2px ${r.color}` : 'inset 0 0 0 1px var(--line)', padding: '12px 4px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, transition: 'box-shadow .2s, transform .15s' }}>
            <b style={{ color: r.color, fontSize: 15 }}>{r.label}</b>
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>{interval(now, next[r.grade].due)}</span>
          </button>
        )
      })}
    </div>
  )
  const suggestion = picked ? RATINGS.find(r => r.grade === picked)!.label : ''

  return (
    <main className="page" style={{ paddingBottom: 'calc(40px + var(--bottom))' }}>
      <Header n={Math.min(i + 1, queue.length)} total={queue.length} onQuit={quit} onMode={() => nav.openSheet(<ModeSheet onApply={nav.closeSheet} />)} />
      <div key={`${i}`} className={i > 0 && side === 'front' ? 'push-in' : undefined}>
        <div ref={cardRef} onClick={!write && side === 'front' ? () => { if (!hold.current.fired) flip() } : undefined}
          onPointerDown={holdStart} onPointerMove={holdMove} onPointerUp={holdEnd} onPointerCancel={holdEnd} onContextMenu={e => e.preventDefault()}
          style={{ WebkitUserSelect: 'none', userSelect: 'none', WebkitTouchCallout: 'none', height: write && side === 'front' ? 316 : 400, background: '#fff', borderRadius: 28, boxShadow: CARD_SHADOW, padding: '20px 22px', display: 'flex', flexDirection: 'column', cursor: !write && side === 'front' ? 'pointer' : undefined, transformStyle: 'preserve-3d' }}>
          {side === 'front' ? front : back}
          {side === 'front' && <Example text={w.example} hide={reverse ? w.fr : undefined} />}
          {side === 'front' && !write && <p className="muted" style={{ fontSize: 13, textAlign: 'center', marginTop: 12 }}>Touche la carte pour la retourner</p>}
        </div>
        <div ref={belowRef} style={{ marginTop: write && side === 'back' ? 0 : 20 }}>
          {side === 'front' && !write && <Btn onClick={flip}>Voir la réponse</Btn>}
          {side === 'front' && write && <AnswerBox onSubmit={submit} placeholder={reverse ? 'En français' : settings.translations === 'pt' ? 'En portugais' : settings.translations === 'en' ? 'En anglais' : 'En portugais ou en anglais'} />}
          {side === 'back' && write && <p className="muted" style={{ fontSize: 13, fontWeight: 600, margin: '24px 0 10px' }}>Suggestion : «&nbsp;{suggestion}&nbsp;». Change si besoin.</p>}
          {side === 'back' && ratings}
          {side === 'back' && write && <div style={{ marginTop: 20 }}><Btn kind={picked ? 'primary' : 'disabled'} onClick={() => picked && rate(picked)}>Continuer</Btn></div>}
        </div>
      </div>
    </main>
  )
}

function okMark(text: string, closest: string): ReactNode {
  const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
  return text.split(/(,\s*)/).map((part, i) => fold(part) === closest ? <span key={i} style={{ color: '#1F9D6B' }}>{part}</span> : part)
}

function AnswerBox({ onSubmit, placeholder }: { onSubmit: (v: string) => void; placeholder: string }) {
  const [v, setV] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { const t = setTimeout(() => ref.current?.focus(), 350); return () => clearTimeout(t) }, [])
  return (
    <>
      <form onSubmit={e => { e.preventDefault(); if (v.trim()) onSubmit(v) }}
        style={{ height: 56, borderRadius: 18, background: '#fff', boxShadow: '0 0 0 2px var(--blue)', display: 'flex', alignItems: 'center', gap: 10, padding: '0 8px 0 18px' }}>
        <input ref={ref} value={v} onChange={e => setV(e.target.value)} placeholder={placeholder} aria-label="Ta réponse"
          autoCapitalize="none" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done"
          style={{ flex: 1, minWidth: 0, height: '100%', fontSize: 17, outline: 'none' }} />
        <button type="submit" aria-label="Valider" style={{ width: 40, height: 40, borderRadius: 999, background: v.trim() ? 'var(--navy)' : '#DDE2EE', color: '#fff', display: 'grid', placeItems: 'center', transition: 'background .2s' }}><ArrowUp size={20} /></button>
      </form>
      <button type="button" onClick={() => onSubmit('')} style={{ display: 'block', margin: '4px auto 0', height: 40, padding: '0 12px', fontWeight: 600, fontSize: 15, color: 'var(--ink2)' }}>Je ne sais pas</button>
    </>
  )
}

