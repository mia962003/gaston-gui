import type { ReactNode } from 'react'

const KINDS = {
  blue: ['#DEE7FF', '#19339E', '#BECDFA'],
  new: ['#FDE8EF', '#D6336C', '#F6C4D5'],
  soft: ['#EEF0F6', '#4A5375', '#E5E9F3'],
  due: ['#FFF1DB', '#A85A00', '#F5D9AA'],
} as const

// Tags have small square-ish corners so they never look like (pill-shaped) buttons
export function Tag({ children, kind = 'blue' }: { children: ReactNode; kind?: keyof typeof KINDS }) {
  const [bg, c, o] = KINDS[kind]
  return (
    <span style={{ height: 24, padding: '0 9px', borderRadius: 6, background: bg, color: c, boxShadow: `inset 0 0 0 1px ${o}`, fontSize: 13, fontWeight: 600, display: 'inline-flex', alignItems: 'center', whiteSpace: 'nowrap', flex: 'none' }}>{children}</span>
  )
}
