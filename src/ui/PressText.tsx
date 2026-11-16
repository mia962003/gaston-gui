import { useRef, type CSSProperties } from 'react'
import { useNav } from '../nav'
import { LookupSheet } from '../sheets/Definition'

// Text where every word can be pressed and held to see its translation.
// Apostrophes split words ("J'ai" -> "J'" + "ai") so the dictionary finds them.
const TOKEN = /([\p{L}\p{M}-]+)/u

export function PressText({ text, style, className, heading }: { text: string; style?: CSSProperties; className?: string; heading?: boolean }) {
  const nav = useNav()
  const timer = useRef<number | undefined>(undefined)
  const start = useRef<{ x: number; y: number } | null>(null)
  const fired = useRef(false)
  const parts = text.split(TOKEN)

  const down = (e: React.PointerEvent<HTMLSpanElement>, word: string, prev?: string) => {
    const el = e.currentTarget
    start.current = { x: e.clientX, y: e.clientY }
    el.style.transition = 'background .35s'
    el.style.background = 'var(--t200)'
    fired.current = false
    timer.current = window.setTimeout(() => {
      fired.current = true
      el.style.background = 'var(--blue)'; el.style.color = '#fff'
      navigator.vibrate?.(10)
      nav.openSheet(<LookupSheet word={word} prev={prev} />)
      window.setTimeout(() => { el.style.background = ''; el.style.color = '' }, 600)
    }, 380)
  }
  const cancel = (e: React.PointerEvent<HTMLSpanElement>) => {
    window.clearTimeout(timer.current)
    if (e.currentTarget.style.color !== 'rgb(255, 255, 255)') e.currentTarget.style.background = ''
  }
  const move = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 8) cancel(e)
  }

  return (
    // a long press opened a word: don't let the tap also open the post around it
    <p className={className} role={heading ? 'heading' : undefined} aria-level={heading ? 1 : undefined} onClickCapture={e => { if (fired.current) { e.stopPropagation(); fired.current = false } }} style={{ fontSize: 17, lineHeight: 1.65, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', WebkitUserSelect: 'none', userSelect: 'none', WebkitTouchCallout: 'none', ...style }}
      onContextMenu={e => e.preventDefault()}>
      {parts.map((p, i) => (i % 2 === 1
        ? <span key={i} onPointerDown={e => down(e, p, /^[\s’']*$/.test(parts[i - 1] ?? '') ? parts[i - 2] : undefined)} onPointerUp={cancel} onPointerLeave={cancel} onPointerCancel={cancel} onPointerMove={move}
            style={{ borderRadius: 5, boxShadow: '0 0 0 2px transparent' }}>{p}</span>
        : p))}
    </p>
  )
}
