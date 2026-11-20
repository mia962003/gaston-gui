import { useEffect, useRef, type CSSProperties } from 'react'
import { useNav } from '../nav'
import { LookupSheet } from '../sheets/Definition'

// Text where every word can be pressed and held to see its translation.
// Hold a word, then (without lifting) slide onto the next words to look up an expression
// ("fait mine de"). Lifting the finger opens the translation; a plain hold works as before.
// Apostrophes split words ("J'ai" -> "J'" + "ai") so the dictionary finds them.
const TOKEN = /([\p{L}\p{M}-]+)/u
const HOLD = 380

// The sentence around the pressed words, kept to about two lines (… where it's cut)
const MAX = 150
export function sentenceAround(text: string, from: number, to: number) {
  const before = text.slice(0, from), after = text.slice(to)
  const s = Math.max(before.search(/[^.!?…\n]*$/), 0)
  const m = after.match(/^[^.!?…\n]*[.!?…]?/)
  const e = to + (m ? m[0].length : 0)
  let start = s, end = e
  if (end - start > MAX) {
    const room = Math.max(MAX - (to - from), 40) / 2
    if (from - start > room) { start = from - room; start = text.indexOf(' ', start) + 1 || start }
    if (end - to > room) { end = to + room; const sp = text.lastIndexOf(' ', end); if (sp > to) end = sp }
  }
  const core = text.slice(start, end).replace(/\s+/g, ' ').trim()
  return `${start > s ? '…' : ''}${core}${end < e ? '…' : ''}`
}

export function PressText({ text, style, className, heading }: { text: string; style?: CSSProperties; className?: string; heading?: boolean }) {
  const nav = useNav()
  const root = useRef<HTMLParagraphElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const start = useRef<{ x: number; y: number; i: number } | null>(null)
  const range = useRef<[number, number] | null>(null) // selected words, once the hold has fired
  const fired = useRef(false)
  const parts = text.split(TOKEN)

  const spans = () => [...(root.current?.querySelectorAll<HTMLElement>('[data-i]') ?? [])]
  const paint = (mode: 'pressing' | 'selected' | 'none') => {
    const [a, b] = range.current ?? [start.current?.i ?? -1, start.current?.i ?? -1]
    // the spaces between selected words are tinted too, so an expression reads as one band
    for (const el of root.current?.querySelectorAll<HTMLElement>('[data-s]') ?? []) {
      const i = Number(el.dataset.s), on = mode === 'selected' && i > a && i < b
      el.style.background = on ? 'var(--blue)' : ''
      el.style.boxShadow = on ? '0 0 0 2px var(--blue)' : ''
    }
    for (const el of spans()) {
      const i = Number(el.dataset.i), on = mode !== 'none' && i >= a && i <= b
      el.style.background = on ? (mode === 'selected' ? 'var(--blue)' : 'var(--t200)') : ''
      el.style.color = on && mode === 'selected' ? '#fff' : ''
      el.style.boxShadow = on && mode === 'selected' ? '0 0 0 2px var(--blue)' : '0 0 0 2px transparent'
    }
  }

  // while selecting, the finger moves the selection instead of scrolling the page
  useEffect(() => {
    const el = root.current
    if (!el) return
    const block = (e: TouchEvent) => { if (range.current) e.preventDefault() }
    el.addEventListener('touchmove', block, { passive: false })
    return () => el.removeEventListener('touchmove', block)
  }, [])

  const reset = () => { window.clearTimeout(timer.current); start.current = null; range.current = null }

  const down = (e: React.PointerEvent<HTMLParagraphElement>) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-i]')
    if (!t) return
    const i = Number(t.dataset.i)
    start.current = { x: e.clientX, y: e.clientY, i }
    fired.current = false
    for (const el of spans()) el.style.transition = 'background .35s, color .2s'
    paint('pressing')
    timer.current = window.setTimeout(() => {
      range.current = [i, i]
      fired.current = true
      paint('selected')
      navigator.vibrate?.(10)
    }, HOLD)
  }

  const move = (e: React.PointerEvent<HTMLParagraphElement>) => {
    if (!start.current) return
    if (!range.current) {
      // moved before the hold: it's a scroll, let it go
      if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 8) { paint('none'); reset() }
      return
    }
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-i]')
    if (!over || !root.current?.contains(over)) return
    const j = Number(over.dataset.i), i = start.current.i
    const next: [number, number] = [Math.min(i, j), Math.max(i, j)]
    // at most 8 words: an expression, not a sentence
    if (next[1] - next[0] > 14 || (next[0] === range.current[0] && next[1] === range.current[1])) return
    range.current = next
    paint('selected')
    navigator.vibrate?.(5)
  }

  const up = () => {
    window.clearTimeout(timer.current)
    if (!range.current || !start.current) { paint('none'); reset(); return }
    const [a, b] = range.current
    const phrase = parts.slice(a, b + 1).join('')
    const before = /^[\s’']*$/.test(parts[a - 1] ?? '') ? parts[a - 2] : undefined
    const from = parts.slice(0, a).join('').length
    const context = sentenceAround(text, from, from + phrase.length)
    nav.openSheet(<LookupSheet word={a === b ? parts[a] : phrase} prev={a === b ? before : undefined} context={context} />)
    window.setTimeout(() => paint('none'), 600)
    reset()
  }

  const cancel = () => { paint('none'); reset() }

  return (
    // a long press opened a word: don't let the tap also open the post around it
    <p ref={root} className={className} role={heading ? 'heading' : undefined} aria-level={heading ? 1 : undefined}
      onClickCapture={e => { if (fired.current) { e.stopPropagation(); fired.current = false } }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}
      onContextMenu={e => e.preventDefault()}
      style={{ fontSize: 17, lineHeight: 1.65, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', WebkitUserSelect: 'none', userSelect: 'none', WebkitTouchCallout: 'none', ...style }}>
      {parts.map((p, i) => (i % 2 === 1
        ? <span key={i} data-i={i} style={{ borderRadius: 5, boxShadow: '0 0 0 2px transparent' }}>{p}</span>
        : i > 0 && i < parts.length - 1 && p.length <= 3 ? <span key={i} data-s={i}>{p}</span> : p))}
    </p>
  )
}
