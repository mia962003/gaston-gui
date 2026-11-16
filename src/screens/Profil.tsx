import { useRef, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Bell, ChevronRight, Download, Map as MapIcon, Upload } from 'lucide-react'
import { db, saveSettings, translationLabel, useSettings, type Settings } from '../db'
import { SheetFrame, useNav } from '../nav'
import { Btn, Card, Switch, TabHeader } from '../ui/kit'
import { NAME } from '../config'
import { readBackup, restoreBackup, saveBackup, type Backup } from '../backup'
import { motsLabel } from '../sheets/WordSheets'

function Chips<T extends string | number>({ options, value, onChange }: { options: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" style={{ display: 'grid', gridTemplateColumns: `repeat(${options.length},1fr)`, gap: 8 }}>
      {options.map(([v, label]) => {
        const on = v === value
        return (
          <button key={String(v)} type="button" role="radio" aria-checked={on} onClick={() => onChange(v)}
            style={{ height: 40, borderRadius: 12, fontSize: 15, fontWeight: on ? 600 : 500, transition: 'background .2s, box-shadow .2s, color .2s',
              background: on ? 'var(--t50)' : '#fff', color: on ? 'var(--navy)' : 'var(--ink2)', boxShadow: on ? 'inset 0 0 0 1.5px var(--blue)' : 'inset 0 0 0 1px var(--line)' }}>{label}</button>
        )
      })}
    </div>
  )
}

function Setting({ title, sub, children, first }: { title: string; sub: string; children: ReactNode; first?: boolean }) {
  return (
    <div style={{ padding: '16px 0', borderTop: first ? undefined : '1px solid var(--line)' }}>
      <b style={{ fontWeight: 600 }}>{title}</b>
      <p className="muted" style={{ fontSize: 14, margin: '2px 0 12px' }}>{sub}</p>
      {children}
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={{ marginTop: 28 }}>
      <h2 className="h2" style={{ fontSize: 18 }}>{title}</h2>
      <Card style={{ padding: '4px 18px', marginTop: 12 }}>{children}</Card>
    </div>
  )
}

function Row({ icon, label, right, onClick, first }: { icon: ReactNode; label: string; right?: ReactNode; onClick?: () => void; first?: boolean }) {
  return (
    <div role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined} onClick={onClick}
      style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 14, padding: '13px 0', textAlign: 'left', cursor: onClick ? 'pointer' : undefined, borderTop: first ? undefined : '1px solid var(--line)' }}>
      <span style={{ color: 'var(--ink2)', display: 'grid' }}>{icon}</span>
      <span style={{ flex: 1, fontWeight: 500 }}>{label}</span>
      {right ?? <ChevronRight size={18} color="var(--muted)" />}
    </div>
  )
}

function RestoreSheet({ backup }: { backup: Backup }) {
  const nav = useNav()
  const date = new Date(backup.savedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
  const go = async () => {
    await restoreBackup(backup)
    nav.closeSheet()
    nav.toast('Ta sauvegarde a été restaurée.')
  }
  return (
    <SheetFrame footer={<><Btn onClick={go}>Restaurer</Btn><Btn kind="secondary" style={{ marginTop: 12 }} onClick={nav.closeSheet}>Annuler</Btn></>}>
      <div style={{ textAlign: 'center' }}>
        <span style={{ width: 64, height: 64, borderRadius: 999, background: 'var(--t50)', color: 'var(--navy)', display: 'inline-grid', placeItems: 'center' }}><Upload size={28} /></span>
        <h2 className="title" style={{ fontSize: 24, lineHeight: 1.2, marginTop: 16 }}>Restaurer cette sauvegarde&nbsp;?</h2>
        <p className="ink2" style={{ marginTop: 8 }}>Elle date du {date} et contient {motsLabel(backup.words.length)}. Tout ce qui est dans Gaston maintenant sera remplacé.</p>
      </div>
    </SheetFrame>
  )
}

export function Profil() {
  const nav = useNav()
  const s = useSettings()
  const stats = useLiveQuery(() => db.words.count(), [])
  const fileInput = useRef<HTMLInputElement>(null)
  if (!s || stats === undefined) return null
  const set = (patch: Partial<Settings>) => saveSettings(patch)

  const save = async () => {
    try { if (await saveBackup()) nav.toast('Ta sauvegarde est enregistrée.') }
    catch { nav.toast('La sauvegarde n’a pas pu être créée. Réessaie.') }
  }
  const pick = async (f: File | undefined) => {
    if (!f) return
    const b = await readBackup(f)
    if (fileInput.current) fileInput.current.value = ''
    if (!b) { nav.toast('Ce fichier n’est pas une sauvegarde de Gaston.'); return }
    nav.openSheet(<RestoreSheet backup={b} />)
  }

  return (
    <main className="page">
      <TabHeader title={`Profil de ${NAME}`} />
      <div>
        <h2 className="h2" style={{ fontSize: 18 }}>Révisions</h2>
        <Card style={{ padding: '0 18px', marginTop: 12 }}>
          <Setting first title="Traductions" sub="Langues affichées sous chaque mot.">
            <Chips options={[['both', 'PT + EN'], ['pt', 'PT'], ['en', 'EN']]} value={s.translations} onChange={v => set({ translations: v })} />
          </Setting>
          <Setting title="Sens des cartes" sub="Trouver la traduction du mot français, ou retrouver le mot français.">
            <Chips options={[['from-fr', `FR → ${translationLabel(s.translations, true)}`], ['to-fr', `${translationLabel(s.translations, true)} → FR`]]} value={s.direction} onChange={v => set({ direction: v })} />
          </Setting>
          <Setting title="Mode de révision" sub="Mélanger : les nouveaux mots se retournent, les autres s’écrivent.">
            <Chips options={[['flip', 'Retourner'], ['write', 'Écrire'], ['mix', 'Mélanger']]} value={s.reviewMode} onChange={v => set({ reviewMode: v })} />
          </Setting>
          <Setting title="Nouveaux mots par jour" sub="Mots jamais vus ajoutés à ta révision du jour.">
            <Chips options={[[5, '5'], [10, '10'], [20, '20'], [30, '30']]} value={s.minutes} onChange={v => set({ minutes: v as Settings['minutes'] })} />
          </Setting>
          <Setting title="Rythme" sub="Intensif raccourcit l’écart entre deux révisions.">
            <Chips options={[['normal', 'Normal'], ['intensive', 'Intensif']]} value={s.rhythm} onChange={v => set({ rhythm: v })} />
          </Setting>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '16px 0', borderTop: '1px solid var(--line)' }}>
            <b style={{ flex: 1, fontWeight: 600 }}>Tolérer les fautes de frappe</b>
            <Switch label="Tolérer les fautes de frappe" on={s.tolerateTypos} onChange={v => set({ tolerateTypos: v })} />
          </div>
        </Card>
      </div>
      <Section title="Au quotidien">
        <Row first icon={<Bell size={20} />} label="Rappel" right={
          <>
            <input type="time" aria-label="Heure du rappel" value={s.reminder.time} onChange={e => e.target.value && set({ reminder: { ...s.reminder, time: e.target.value } })}
              className="title" style={{ fontSize: 15, color: 'var(--navy)', background: 'var(--t50)', borderRadius: 10, padding: '4px 8px', width: 84, textAlign: 'center', opacity: s.reminder.on ? 1 : .45 }} />
            <Switch label="Rappel" on={s.reminder.on} onChange={on => set({ reminder: { ...s.reminder, on } })} />
          </>
        } />
      </Section>
      <Section title="Tes données">
        <Row first icon={<Download size={20} />} label="Sauvegarder mes mots" onClick={save} />
        <Row icon={<Upload size={20} />} label="Restaurer une sauvegarde" onClick={() => fileInput.current?.click()} />
      </Section>
      <Section title="Aide">
        <Row first icon={<MapIcon size={20} />} label="Revoir le guide" onClick={() => nav.setGuide(true)} />
      </Section>
      <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={e => pick(e.target.files?.[0])} />
      <p className="muted" style={{ fontSize: 13, textAlign: 'center', marginTop: 24 }}>Gaston · version 0.1 · {motsLabel(stats)}</p>
    </main>
  )
}
