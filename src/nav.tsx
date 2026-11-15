import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { CloseBtn } from './ui/kit'

// Tabs switch instantly. Sub-pages slide in from the right on top of the tab.
// Sheets slide up from the bottom. Toasts drop in at the top.

export type Tab = 'Accueil' | 'Lire' | 'Mots' | 'Cartes' | 'Profil'
export interface Route { name: string; props?: Record<string, unknown>; key: number; leaving?: boolean }
export interface SheetSpec { title?: string; body: ReactNode; footer?: ReactNode }

interface Nav {
  tab: Tab
  setTab: (t: Tab) => void
  stack: Route[]
  push: (name: string, props?: Record<string, unknown>) => void
  pop: () => void
  openSheet: (s: SheetSpec) => void
  closeSheet: () => void
  toast: (text: string) => void
}

const Ctx = createContext<Nav | null>(null)
export const useNav = () => useContext(Ctx)!

export function NavProvider({ children, renderRoute }: { children: (tabContent: ReactNode) => ReactNode; renderRoute: (r: Route) => ReactNode }) {
  const [tab, setTabState] = useState<Tab>('Accueil')
  const [stack, setStack] = useState<Route[]>([])
  const [sheet, setSheet] = useState<SheetSpec | null>(null)
  const [sheetOut, setSheetOut] = useState(false)
  const [toastText, setToastText] = useState<string | null>(null)
  const seq = useRef(0)
  const toastTimer = useRef<number | undefined>(undefined)

  const setTab = useCallback((t: Tab) => { setStack([]); setTabState(t) }, [])
  const push = useCallback((name: string, props?: Record<string, unknown>) => {
    setStack(s => [...s, { name, props, key: ++seq.current }])
  }, [])
  const pop = useCallback(() => {
    setStack(s => s.length ? s.map((r, i) => i === s.length - 1 ? { ...r, leaving: true } : r) : s)
    window.setTimeout(() => setStack(s => s.filter(r => !r.leaving)), 280)
  }, [])
  const openSheet = useCallback((s: SheetSpec) => { setSheetOut(false); setSheet(s) }, [])
  const closeSheet = useCallback(() => { setSheetOut(true); window.setTimeout(() => { setSheet(null); setSheetOut(false) }, 250) }, [])
  const toast = useCallback((text: string) => {
    window.clearTimeout(toastTimer.current)
    setToastText(text)
    toastTimer.current = window.setTimeout(() => setToastText(null), 2600)
  }, [])

  const nav: Nav = { tab, setTab, stack, push, pop, openSheet, closeSheet, toast }
  return (
    <Ctx.Provider value={nav}>
      {children(
        <>
          {stack.map(r => (
            <div key={r.key} className={`layer ${r.leaving ? 'push-out' : 'push-in'}`} style={{ zIndex: 35 }}>{renderRoute(r)}</div>
          ))}
          {sheet && (
            <>
              <div className={`scrim ${sheetOut ? 'out' : ''}`} onClick={closeSheet} />
              <section className={`sheet ${sheetOut ? 'out' : ''}`} role="dialog" aria-modal="true" aria-label={sheet.title}>
                <div className="sheet-top"><span className="sheet-grip" /><CloseBtn onClick={closeSheet} /></div>
                <div className="sheet-body">
                  {sheet.title && <h2 className="title" style={{ fontSize: 24, lineHeight: 1.2, marginBottom: 20 }}>{sheet.title}</h2>}
                  {sheet.body}
                </div>
                {sheet.footer && <div className="sheet-foot">{sheet.footer}</div>}
              </section>
            </>
          )}
          {toastText && <div className="toast" role="status">{toastText}</div>}
        </>
      )}
    </Ctx.Provider>
  )
}
