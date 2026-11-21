import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { CloseBtn } from './ui/kit'

// Tabs switch instantly. Sub-pages slide in from the right on top of the tab.
// Sheets slide up from the bottom. Toasts drop in at the top.

export type Tab = 'Accueil' | 'Lire' | 'Mots' | 'Cartes' | 'Profil'
export interface Route { name: string; props?: Record<string, unknown>; key: number; leaving?: boolean }

interface Nav {
  tab: Tab
  setTab: (t: Tab) => void
  stack: Route[]
  push: (name: string, props?: Record<string, unknown>) => void
  pop: () => void
  replace: (name: string, props?: Record<string, unknown>) => void
  openSheet: (content: ReactNode) => void
  closeSheet: () => void
  toast: (text: string) => void
  tabsHidden: boolean
  guide: boolean
  setGuide: (on: boolean) => void
  hideTabs: (hidden: boolean) => void
}

const Ctx = createContext<Nav | null>(null)
export const useNav = () => useContext(Ctx)!

export function NavProvider({ children, renderRoute }: { children: (tabContent: ReactNode) => ReactNode; renderRoute: (r: Route) => ReactNode }) {
  const [tab, setTabState] = useState<Tab>('Accueil')
  const [stack, setStack] = useState<Route[]>([])
  const [sheet, setSheet] = useState<ReactNode | null>(null)
  const [sheetOut, setSheetOut] = useState(false)
  // each toast is its own card: a new one drops in while the previous one slides away
  const [toasts, setToasts] = useState<{ id: number; text: string; out?: boolean; late?: boolean }[]>([])
  const [tabsHidden, hideTabs] = useState(false)
  const [guide, setGuide] = useState(false)
  const seq = useRef(0)
  const toastTimer = useRef<number | undefined>(undefined)

  const setTab = useCallback((t: Tab) => { setStack([]); setTabState(t) }, [])
  const push = useCallback((name: string, props?: Record<string, unknown>) => {
    setStack(s => [...s, { name, props, key: ++seq.current }])
  }, [])
  const pop = useCallback(() => {
    setStack(s => s.length ? s.map((r, i) => i === s.length - 1 ? { ...r, leaving: true } : r) : s)
    window.setTimeout(() => setStack(s => s.filter(r => !r.leaving)), 300)
  }, [])
  const replace = useCallback((name: string, props?: Record<string, unknown>) => {
    setStack(s => [...s.slice(0, -1), { name, props, key: ++seq.current }])
  }, [])
  const openSheet = useCallback((content: ReactNode) => { setSheetOut(false); setSheet(content) }, [])
  const closeSheet = useCallback(() => { setSheetOut(true); window.setTimeout(() => { setSheet(null); setSheetOut(false) }, 250) }, [])
  const toast = useCallback((text: string) => {
    window.clearTimeout(toastTimer.current)
    const id = ++seq.current
    setToasts(ts => [...ts.map(t => ({ ...t, out: true })), { id, text, late: ts.some(t => !t.out) }])
    window.setTimeout(() => setToasts(ts => ts.filter(t => !t.out)), 260)
    toastTimer.current = window.setTimeout(() => {
      setToasts(ts => ts.map(t => ({ ...t, out: true })))
      window.setTimeout(() => setToasts(ts => ts.filter(t => !t.out)), 260)
    }, 2600)
  }, [])

  const nav: Nav = { tab, setTab, stack, push, pop, replace, openSheet, closeSheet, toast, tabsHidden, hideTabs, guide, setGuide }
  return (
    <Ctx.Provider value={nav}>
      {children(
        <>
          {stack.map((r, i) => (
            <div key={r.key} className={`layer page-layer ${r.leaving ? 'push-out' : 'push-in'} ${stack.slice(i + 1).some(x => !x.leaving) ? 'under' : ''}`} style={{ zIndex: 35, animation: r.leaving ? 'push-out .3s var(--ease-out) both' : undefined }}
              // once the page has slid in, drop the animation: a finished slide would otherwise keep bars like "Déplacer" from staying at the bottom
              onAnimationEnd={e => { if (e.target === e.currentTarget && !r.leaving) e.currentTarget.style.animation = 'none' }}>{renderRoute(r)}</div>
          ))}
          {sheet && (
            <>
              <div className={`scrim ${sheetOut ? 'out' : ''}`} onClick={closeSheet} />
              <section className={`sheet ${sheetOut ? 'out' : ''}`} role="dialog" aria-modal="true">
                <div className="sheet-top"><span className="sheet-grip" /><CloseBtn onClick={closeSheet} /></div>
                {sheet}
              </section>
            </>
          )}
          {toasts.map(t => <div key={t.id} className={`toast ${t.out ? 'out' : ''}`} style={t.late && !t.out ? { animationDelay: '.15s' } : undefined} role="status">{t.text}</div>)}
        </>
      )}
    </Ctx.Provider>
  )
}

// The inside of a sheet: optional title, a body that scrolls (with a fade only when it overflows), a footer that stays put.
export function SheetFrame({ title, header, children, footer }: { title?: string; header?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const body = useRef<HTMLDivElement>(null)
  const [over, setOver] = useState(false)
  useEffect(() => {
    const el = body.current
    if (!el) return
    const check = () => setOver(el.scrollHeight > el.clientHeight + 1 && el.scrollTop + el.clientHeight < el.scrollHeight - 2)
    check()
    const ro = new ResizeObserver(check); ro.observe(el); if (el.firstElementChild) ro.observe(el.firstElementChild)
    el.addEventListener('scroll', check)
    return () => { ro.disconnect(); el.removeEventListener('scroll', check) }
  }, [])
  return (
    <>
      {header && <div style={{ flex: 'none' }}>{header}</div>}
      <div style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        <div className="sheet-body" ref={body}>
          <div>
            {title && <h2 className="title" style={{ fontSize: 20, lineHeight: 1.2, marginBottom: 20 }}>{title}</h2>}
            {children}
          </div>
        </div>
        {over && <span style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 36, background: 'linear-gradient(rgba(255,255,255,0),#fff)', pointerEvents: 'none' }} />}
      </div>
      {footer && <div className="sheet-foot">{footer}</div>}
    </>
  )
}
