import { useEffect, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, Check, ChevronLeft, ChevronRight, Ellipsis, FolderInput, FolderMinus, FolderOpen, Pencil, Play, Plus, Trash2, X } from 'lucide-react'
import { db, addedGastonPacks, norm, type Pack, type Word } from '../db'
import { dayKey } from '../dates'
import { SheetFrame, useNav } from '../nav'
import { Btn, Card, CheckBox, RevealHeader, RoundBtn, SubHeader, TabHeader } from '../ui/kit'
import { PackIcon, type Tone } from '../ui/packIcons'
import { PandaCard } from '../ui/PandaCard'
import { Tag } from '../ui/Tag'
import { BOOSTS, THEME_PACKS, gastonPack, lookOf } from '../data/packs'
import { addGastonPack, deletePack, moveWords, removeGastonPack } from '../packActions'
import { useQueue } from '../queue'
import { SearchBar } from './Mots'
import { ChoosePack, CreatePack, FicheMot, motsLabel, usePacksWithCounts } from '../sheets/WordSheets'

const AMBER = '#B86A12'

function SecHead({ title, link, onLink, mt = 36, size = 20 }: { title: string; link?: string; onLink?: () => void; mt?: number; size?: number }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: `${mt}px 0 14px` }}>
      <h2 className="h2" style={{ fontSize: size }}>{title}</h2>
      {link && <button type="button" onClick={onLink} style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--navy)', fontWeight: 600, fontSize: 15 }}>{link} <ArrowRight size={16} /></button>}
    </div>
  )
}

// "24 mots · 3 à revoir", with the part to review in dark pink
export function PackCount({ count, due }: { count: number; due: number }) {
  return <span style={{ fontSize: 13, color: 'var(--muted)' }}>{motsLabel(count)}{due > 0 && <> · <span style={{ color: 'var(--rose)', fontWeight: 600 }}>{due} à revoir</span></>}</span>
}

function Stack({ total, reviews, news }: { total: number; reviews: number; news: number }) {
  const card: React.CSSProperties = { position: 'absolute', inset: 0, borderRadius: 22, background: '#fff', boxShadow: '0 8px 24px rgba(25,51,158,.12)' }
  const pill = (t: string, c: string) => (
    <span style={{ height: 26, padding: '0 10px', borderRadius: 6, background: 'var(--grey)', color: 'var(--ink2)', fontSize: 13, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <i style={{ width: 8, height: 8, borderRadius: '50%', background: c }} />{t}
    </span>
  )
  return (
    <div data-guide="stack" style={{ position: 'relative', height: 214, width: 214, margin: '28px auto 32px' }}>
      <div style={{ ...card, background: '#F6F8FF', transform: 'rotate(-7deg) translate(-8px,6px)' }} />
      <div style={{ ...card, background: '#FBFCFF', transform: 'rotate(5deg) translate(8px,4px)' }} />
      <div style={{ ...card, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, textAlign: 'center' }}>
        <h2 className="h2">Révision du jour</h2>
        <span style={{ fontSize: 15, color: 'var(--muted)' }}>{total} carte{total > 1 ? 's' : ''}</span>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, marginTop: 4 }}>
          {reviews > 0 && pill(`${reviews} à revoir`, AMBER)}
          {news > 0 && pill(`${news} nouveau${news > 1 ? 'x' : ''}`, 'var(--pink)')}
        </div>
      </div>
    </div>
  )
}

function GastonGridCard({ id, added, onOpen }: { id: string; added: boolean; onOpen: () => void }) {
  const gp = gastonPack(id)!
  const [icon, tone] = lookOf(id)
  return (
    <button type="button" onClick={onOpen} className="card" style={{ padding: 16, textAlign: 'left', display: 'block', width: '100%' }}>
      <PackIcon icon={icon} tone={tone} size={44} />
      <b style={{ display: 'block', fontWeight: 600, marginTop: 12 }}>{gp.name}</b>
      <span style={{ fontSize: 13, color: added ? 'var(--navy)' : 'var(--muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
        {added ? <><Check size={14} />Dans tes packs</> : motsLabel(gp.words.length)}
      </span>
    </button>
  )
}

/* ---------- Aperçu d'un pack de Gaston ---------- */

export function GastonPackSheet({ id }: { id: string }) {
  const nav = useNav()
  const gp = gastonPack(id)!
  const [icon, tone] = lookOf(id)
  const boost = BOOSTS.find(b => b.id === id)
  const added = useLiveQuery(addedGastonPacks, [], undefined)?.includes(id)
  const [busy, setBusy] = useState(false)
  const add = async () => {
    setBusy(true)
    await addGastonPack(id)
    nav.closeSheet()
    nav.toast(boost ? 'Ces mots ont été ajoutés à ton pack.' : `Le pack « ${gp.name} » a été ajouté.`)
  }
  return (
    <SheetFrame footer={added
      ? <Btn kind="secondary" icon={Check} onClick={() => nav.openSheet(<RemoveGastonPack id={id} />)}>Déjà dans tes packs</Btn>
      : <Btn icon={Plus} onClick={add} disabled={busy}>{boost ? `Ajouter à mes ${boost.into}` : 'Ajouter le pack'}</Btn>}
      // the pack's name and description stay put; only the list of words scrolls
      header={<div style={{ paddingBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <PackIcon icon={icon} tone={tone} size={64} />
          <div><h2 className="title" style={{ fontSize: 20, lineHeight: 1.2 }}>{gp.name}</h2><span style={{ fontSize: 15, color: 'var(--muted)' }}>{motsLabel(gp.words.length)}</span></div>
        </div>
        {gp.description && <p className="ink2" style={{ fontSize: 15, marginTop: 16 }}>{gp.description}</p>}
      </div>}>
      <div style={{ borderRadius: 18, boxShadow: 'inset 0 0 0 1px var(--line)', padding: '0 18px' }}>
        {gp.words.map((w, i) => (
          <div key={w.fr} style={{ padding: '11px 0', borderTop: i ? '1px solid var(--line)' : undefined }}>
            <b style={{ display: 'block', fontWeight: 600 }}>{w.fr}</b>
            <span style={{ fontSize: 14, color: 'var(--muted)' }}>{[w.pt, w.en].filter(Boolean).join(' · ')}</span>
          </div>
        ))}
      </div>
    </SheetFrame>
  )
}

function RemoveGastonPack({ id }: { id: string }) {
  const nav = useNav()
  const gp = gastonPack(id)!
  const boost = BOOSTS.find(b => b.id === id)
  const go = async () => {
    await removeGastonPack(id)
    nav.closeSheet()
    nav.toast(boost ? 'Ces mots ont été retirés de ton pack.' : `Le pack «\u00a0${gp.name}\u00a0» a été retiré.`)
  }
  return (
    <SheetFrame footer={<><Btn kind="danger" onClick={go}>{boost ? 'Retirer ces mots' : 'Retirer le pack'}</Btn><Btn kind="secondary" style={{ marginTop: 12 }} onClick={nav.closeSheet}>Annuler</Btn></>}>
      <div style={{ textAlign: 'center' }}>
        <span style={{ width: 64, height: 64, borderRadius: 999, background: 'var(--red-bg)', color: 'var(--red)', display: 'inline-grid', placeItems: 'center' }}><Trash2 size={28} /></span>
        <h2 className="title" style={{ fontSize: 20, lineHeight: 1.2, marginTop: 16 }}>
          {boost ? <>Retirer les {boost.label}&nbsp;?</> : <>Retirer le pack <span style={{ whiteSpace: 'nowrap' }}>«&nbsp;{gp.name}&nbsp;»&nbsp;?</span></>}
        </h2>
        <p className="ink2" style={{ marginTop: 8 }}>
          {boost ? `Ils seront supprimés de ton pack ${boost.into.charAt(0).toUpperCase() + boost.into.slice(1)}, avec leurs progrès de révision. Les mots que tu as ajoutés toi-même restent.`
            : 'Ses mots seront supprimés de tes cartes, avec leurs progrès de révision. Les mots que tu as ajoutés toi-même restent dans Mes mots.'}
        </p>
      </div>
    </SheetFrame>
  )
}

/* ---------- Onglet Cartes ---------- */

export function Cartes() {
  const nav = useNav()
  const q = useQueue()
  const total = useLiveQuery(() => db.words.count(), [])
  const packs = usePacksWithCounts()
  const added = useLiveQuery(addedGastonPacks, [], [] as string[])
  const started = useLiveQuery(async () => ((await db.days.get(dayKey()))?.reviewed ?? 0) > 0, [], false)
  if (!q || total === undefined) return null

  let hero: ReactNode
  if (total === 0) {
    hero = <PandaCard title="Rien à réviser !" text="Ajoute un pack de Gaston ou garde des mots en lisant, et tes cartes arriveront ici." />
  } else if (q.total > 0) {
    const min = Math.max(1, Math.round((q.total * 15) / 60))
    hero = (
      <div style={{ borderRadius: 28, padding: '24px 20px 20px', background: 'linear-gradient(160deg,#E2EAFF,#C4D4FF)', boxShadow: '0 8px 24px rgba(25,51,158,.1)' }}>
        <h2 className="h2" style={{ fontSize: 20 }}>{q.total} carte{q.total > 1 ? 's' : ''} t’attend{q.total > 1 ? 'ent' : ''}</h2>
        <p className="ink2" style={{ marginTop: 4 }}>Environ {min} minute{min > 1 ? 's' : ''}.</p>
        <Stack total={q.total} reviews={q.reviews} news={q.news} />
        <Btn onClick={() => nav.push('Revision')}>{started ? 'Continuer la révision' : 'Commencer la révision'}</Btn>
      </div>
    )
  } else {
    hero = <PandaCard text="Tu as terminé tes révisions pour aujourd’hui !" extra="Tu peux quand même réviser tes packs." />
  }

  // show the theme packs he doesn't have yet first
  const grid = [...THEME_PACKS].sort((a, b) => Number(added.includes(a.id)) - Number(added.includes(b.id))).slice(0, 4)
  const createPack = () => nav.openSheet(<CreatePack onDone={async id => {
    nav.closeSheet()
    if (!id) return
    const p = await db.packs.get(id)
    nav.toast(`Le pack « ${p?.name} » a été créé.`)
    nav.push('MonPack', { packId: id })
  }} />)

  return (
    <main className="page">
      <TabHeader title="Cartes" sub={q.total > 0 ? `${q.total} carte${q.total > 1 ? 's' : ''} à réviser` : started ? 'Révisions faites pour aujourd’hui' : 'Rien à réviser pour aujourd’hui'} />
      {hero}
      <div data-guide="packs">
      <SecHead title="Mes packs" />
      <Card style={{ padding: '8px 16px 12px' }}>
        {packs.map((p, i) => (
          <button key={p.id} type="button" onClick={() => nav.push('MonPack', { packId: p.id })}
            style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 14, padding: '12px 0', textAlign: 'left', borderTop: i ? '1px solid var(--line)' : undefined }}>
            <PackIcon icon={p.icon} tone={p.tone as Tone} size={40} />
            <span style={{ flex: 1 }}><b style={{ display: 'block', fontWeight: 600 }}>{p.name}</b><PackCount count={p.count} due={p.due} /></span>
            <ChevronRight size={20} color="var(--muted)" />
          </button>
        ))}
        <button type="button" onClick={createPack} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 14, padding: '12px 0 2px', borderTop: packs.length ? '1px solid var(--line)' : undefined, color: 'var(--navy)', fontWeight: 600 }}>
          <span style={{ width: 40, height: 40, borderRadius: 12, border: '1.5px dashed var(--t200)', display: 'grid', placeItems: 'center' }}><Plus size={20} /></span>Créer un pack
        </button>
      </Card>
      </div>
      <SecHead title="Packs de Gaston" link="Tout voir" onLink={() => nav.push('TousLesPacks')} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        {grid.map(p => <GastonGridCard key={p.id} id={p.id} added={added.includes(p.id)} onOpen={() => nav.openSheet(<GastonPackSheet id={p.id} />)} />)}
      </div>
    </main>
  )
}

/* ---------- Tous les packs de Gaston ---------- */

function BoostRow({ id, first, added }: { id: string; first?: boolean; added: boolean }) {
  const nav = useNav()
  const b = BOOSTS.find(x => x.id === id)!
  const [icon, tone] = lookOf(id)
  return (
    <button type="button" onClick={() => nav.openSheet(<GastonPackSheet id={id} />)}
      style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 14, padding: '12px 0', textAlign: 'left', borderTop: first ? undefined : '1px solid var(--line)' }}>
      <PackIcon icon={icon} tone={tone} size={40} />
      <span style={{ flex: 1 }}><b style={{ display: 'block', fontWeight: 600 }}>{b.label}</b><span style={{ fontSize: 13, color: 'var(--muted)' }}>{added ? 'Déjà dans tes ' + b.into : 'S’ajoute à tes ' + b.into}</span></span>
      <span role="button" aria-label={added ? 'Retirer' : 'Ajouter'} onClick={e => { e.stopPropagation(); nav.openSheet(added ? <RemoveGastonPack id={id} /> : <GastonPackSheet id={id} />) }}
        style={{ width: 40, height: 40, borderRadius: 999, background: added ? 'var(--blue)' : 'var(--t50)', color: added ? '#fff' : 'var(--navy)', display: 'grid', placeItems: 'center', flex: 'none', transition: 'background .2s' }}>{added ? <Check size={20} /> : <Plus size={20} />}</span>
    </button>
  )
}

export function TousLesPacks() {
  const nav = useNav()
  const added = useLiveQuery(addedGastonPacks, [], [] as string[])
  return (
    <main className="page">
      <SubHeader title="Packs de Gaston" onBack={nav.pop} />
      <SecHead title="Pour compléter tes packs" mt={8} size={18} />
      <Card style={{ padding: '4px 16px' }}>{BOOSTS.map((b, i) => <BoostRow key={b.id} id={b.id} first={i === 0} added={added.includes(b.id)} />)}</Card>
      <SecHead title="Par thème" mt={32} size={18} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        {THEME_PACKS.map(p => <GastonGridCard key={p.id} id={p.id} added={added.includes(p.id)} onOpen={() => nav.openSheet(<GastonPackSheet id={p.id} />)} />)}
      </div>
    </main>
  )
}

/* ---------- Mon pack ---------- */

// Nouveau: never reviewed. À revoir: due today.
function stateTag(w: Word) {
  if (!w.srs) return <Tag kind="new">Nouveau</Tag>
  if (w.due <= Date.now()) return <Tag kind="due">À revoir</Tag>
  return null
}

function WordLine({ w, first, check, onClick, tag }: { w: Word; first: boolean; check?: boolean; onClick: () => void; tag?: ReactNode }) {
  return (
    <button type="button" onClick={onClick} role={check === undefined ? undefined : 'checkbox'} aria-checked={check}
      style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '11px 0', textAlign: 'left', borderTop: first ? undefined : '1px solid var(--line)' }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <b style={{ display: 'block', fontWeight: 600 }}>{w.fr}</b>
        <span style={{ display: 'block', fontSize: 14, color: 'var(--muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{[w.pt, w.en].filter(Boolean).join(' · ')}</span>
      </span>
      {tag}
      {check !== undefined && <CheckBox on={check} />}
    </button>
  )
}

function PackOptions({ pack }: { pack: Pack }) {
  const nav = useNav()
  const row = (icon: ReactNode, label: string, onClick: () => void, danger = false, first = false) => (
    <button type="button" onClick={onClick} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 14, padding: '14px 0', textAlign: 'left', fontWeight: 600, color: danger ? 'var(--red)' : 'var(--ink)', borderTop: first ? undefined : '1px solid var(--line)' }}>
      {icon}{label}
    </button>
  )
  return (
    <SheetFrame title={pack.name}>
      {row(<Plus size={20} color="var(--navy)" />, 'Ajouter des mots', () => { nav.closeSheet(); nav.push('ChoisirMots', { packId: pack.id }) }, false, true)}
      {row(<Pencil size={20} color="var(--navy)" />, 'Renommer le pack', () => nav.openSheet(<CreatePack pack={pack} onDone={() => { nav.closeSheet(); nav.toast('Tes modifications sont enregistrées.') }} />))}
      {row(<Trash2 size={20} />, 'Supprimer le pack', () => nav.openSheet(<DeletePack pack={pack} />), true)}
    </SheetFrame>
  )
}

function DeletePack({ pack }: { pack: Pack }) {
  const nav = useNav()
  const del = async () => {
    await deletePack(pack.id)
    nav.closeSheet(); nav.pop()
    nav.toast(`Le pack « ${pack.name} » a été supprimé.`)
  }
  return (
    <SheetFrame footer={<><Btn kind="danger" onClick={del}>Supprimer le pack</Btn><Btn kind="secondary" style={{ marginTop: 12 }} onClick={nav.closeSheet}>Annuler</Btn></>}>
      <div style={{ textAlign: 'center' }}>
        <span style={{ width: 64, height: 64, borderRadius: 999, background: 'var(--red-bg)', color: 'var(--red)', display: 'inline-grid', placeItems: 'center' }}><Trash2 size={28} /></span>
        <h2 className="title" style={{ fontSize: 20, lineHeight: 1.2, marginTop: 16 }}>Supprimer le pack <span style={{ whiteSpace: 'nowrap' }}>«&nbsp;{pack.name}&nbsp;»&nbsp;?</span></h2>
        <p className="ink2" style={{ marginTop: 8 }}>Ses mots restent dans Mes mots, sans pack, avec leurs progrès de révision.</p>
      </div>
    </SheetFrame>
  )
}

function BottomBar({ children }: { children: ReactNode }) {
  // takes the tab bar's place while selecting
  const { hideTabs } = useNav()
  useEffect(() => { hideTabs(true); return () => hideTabs(false) }, [hideTabs])
  return (
    <div style={{ position: 'fixed', left: 12, right: 12, bottom: 'calc(12px + var(--bottom))', zIndex: 37, background: '#fff', borderRadius: 26, boxShadow: '0 16px 40px rgba(25,51,158,.16)', padding: 10, display: 'flex', gap: 8 }}>
      {children}
    </div>
  )
}

export function MonPack({ packId }: { packId: string }) {
  const nav = useNav()
  const pack = useLiveQuery(() => db.packs.get(packId), [packId])
  const words = useLiveQuery(() => db.words.where('packId').equals(packId).reverse().sortBy('createdAt'), [packId])
  const [q, setQ] = useState('')
  const added = useLiveQuery(addedGastonPacks, [], [] as string[])
  const [sel, setSel] = useState<number[] | null>(null)
  if (!pack || !words) return null
  const nq = norm(q)
  const shown = nq ? words.filter(w => norm(`${w.fr} ${w.pt} ${w.en}`).includes(nq)) : words
  const now = Date.now()
  const due = words.filter(w => w.srs && w.due <= now).length
  const boost = BOOSTS.find(b => b.into === pack.id && !added.includes(b.id))

  if (sel) {
    const all = sel.length === words.length
    const toggle = (id: number) => setSel(s => s!.includes(id) ? s!.filter(x => x !== id) : [...s!, id])
    const move = () => nav.openSheet(
      <ChoosePack selected={null} allowNone={false} cta="Confirmer" title={`Déplacer ${motsLabel(sel.length)} vers…`}
        onPick={async id => {
          if (!id) return
          await moveWords(sel, id); nav.closeSheet(); setSel(null)
          nav.toast('Les mots ont été déplacés.')
        }} />)
    const remove = async () => {
      await moveWords(sel, null); setSel(null)
      nav.toast('Les mots ont été retirés du pack.')
    }
    return (
      <>
        <main className="page">
          <RevealHeader><header style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <RoundBtn label="Annuler" icon={X} onClick={() => setSel(null)} />
            <b style={{ flex: 1, textAlign: 'center', fontWeight: 700, fontSize: 17 }}>{sel.length} sélectionné{sel.length > 1 ? 's' : ''}</b>
            <button type="button" onClick={() => setSel(all ? [] : words.map(w => w.id!))} style={{ fontSize: 15, fontWeight: 600, color: 'var(--navy)', width: 64, textAlign: 'right' }}>{all ? 'Aucun' : 'Tout'}</button>
          </header></RevealHeader>
          <Card style={{ padding: '4px 18px' }}>
            {words.map((w, i) => <WordLine key={w.id} w={w} first={i === 0} check={sel.includes(w.id!)} onClick={() => toggle(w.id!)} />)}
          </Card>
        </main>
        <BottomBar>
          <Btn icon={FolderInput} kind={sel.length ? 'primary' : 'disabled'} style={{ flex: 1, height: 48 }} onClick={move}>Déplacer</Btn>
          <Btn icon={FolderMinus} kind={sel.length ? 'secondary' : 'disabled'} style={{ width: 'auto', flex: 'none', height: 48, padding: '0 18px' }} onClick={remove}>Retirer</Btn>
        </BottomBar>
      </>
    )
  }

  const head = (
    <>
      <RevealHeader><header style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <RoundBtn label="Retour" icon={ChevronLeft} onClick={nav.pop} />
        <span style={{ flex: 1 }} />
        <RoundBtn label="Options du pack" icon={Ellipsis} onClick={() => nav.openSheet(<PackOptions pack={pack} />)} />
      </header></RevealHeader>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <PackIcon icon={pack.icon} tone={pack.tone as Tone} size={64} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 className="title" style={{ fontSize: 20, lineHeight: 1.2 }}>{pack.name}</h2>
          <div style={{ marginTop: 4, fontSize: 15 }}><PackCount count={words.length} due={due} /></div>
        </div>
      </div>
      <div style={{ marginTop: 20 }}>
        <Btn icon={Play} kind={words.length ? 'primary' : 'disabled'} onClick={() => nav.push('Revision', { packId })}>Réviser ce pack</Btn>
      </div>
      {words.length > 0 && <p className="muted" style={{ fontSize: 13, textAlign: 'center', marginTop: 10 }}>Tous les mots du pack. Tes réponses comptent pour tes prochaines révisions.</p>}
    </>
  )
  const boostCard = boost && (
    <>
      <SecHead title="Compléter ce pack" mt={32} size={18} />
      <Card style={{ padding: '4px 16px' }}><BoostRow id={boost.id} first added={false} /></Card>
    </>
  )

  if (words.length === 0) {
    return (
      <main style={{ minHeight: '100%', display: 'flex', flexDirection: 'column', padding: 'var(--top) 20px calc(106px + var(--bottom))' }}>
        {head}{boostCard}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center', padding: '32px 12px 0' }}>
          <span style={{ width: 72, height: 72, borderRadius: 999, background: 'var(--t100)', color: 'var(--navy)', display: 'grid', placeItems: 'center', marginBottom: 20 }}><FolderOpen size={32} /></span>
          <h2 className="h2">Ce pack est vide</h2>
          <p className="ink2" style={{ marginTop: 8, maxWidth: 290 }}>Ajoute des mots depuis Mes mots, ou en gardant un mot pendant ta lecture.</p>
          <div style={{ marginTop: 24, width: '100%' }}><Btn kind="secondary" icon={Plus} onClick={() => nav.push('ChoisirMots', { packId })}>Choisir dans Mes mots</Btn></div>
        </div>
      </main>
    )
  }

  return (
    <main className="page">
      {head}{boostCard}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 32 }}>
        <h2 className="h2" style={{ fontSize: 18 }}>{motsLabel(words.length)}</h2>
        <button type="button" onClick={() => setSel([])} style={{ fontSize: 15, fontWeight: 600, color: 'var(--navy)' }}>Sélectionner</button>
      </div>
      {words.length > 20 && <div style={{ marginTop: 12 }}><SearchBar q={q} setQ={setQ} /></div>}
      {shown.length > 0
        ? <Card style={{ padding: '4px 18px', marginTop: 12 }}>
            {shown.map((w, i) => <WordLine key={w.id} w={w} first={i === 0} tag={stateTag(w)} onClick={() => nav.openSheet(<FicheMot id={w.id!} />)} />)}
          </Card>
        : <p className="muted" style={{ textAlign: 'center', marginTop: 24 }}>Aucun mot de ce pack ne correspond.</p>}
    </main>
  )
}

/* ---------- Choisir dans Mes mots ---------- */

export function ChoisirMots({ packId }: { packId: string }) {
  const nav = useNav()
  const pack = useLiveQuery(() => db.packs.get(packId), [packId])
  const words = useLiveQuery(async () => (await db.words.orderBy('createdAt').reverse().toArray()).filter(w => w.packId !== packId), [packId])
  const packs = usePacksWithCounts()
  const [sel, setSel] = useState<number[]>([])
  if (!pack || !words) return null
  const name = new Map(packs.map(p => [p.id, p.name]))
  const toggle = (id: number) => setSel(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id])
  const add = async () => {
    await moveWords(sel, packId); nav.pop()
    nav.toast('Ces mots ont été ajoutés au pack.')
  }
  return (
    <>
      <main className="page">
        <SubHeader title="Ajouter des mots" onBack={nav.pop} />
        {words.length === 0
          ? <p className="ink2" style={{ textAlign: 'center', marginTop: 24 }}>Tous tes mots sont déjà dans ce pack.</p>
          : <>
              <p className="muted" style={{ fontSize: 15, margin: '0 0 12px' }}>Un mot ne peut être que dans un pack : s’il est déjà dans un autre, il sera déplacé.</p>
              <Card style={{ padding: '4px 18px' }}>
                {words.map((w, i) => <WordLine key={w.id} w={w} first={i === 0} check={sel.includes(w.id!)} onClick={() => toggle(w.id!)}
                  tag={w.packId && name.get(w.packId) ? <Tag kind="soft">{name.get(w.packId)}</Tag> : undefined} />)}
              </Card>
            </>}
      </main>
      {words.length > 0 && (
        <BottomBar>
          <Btn kind={sel.length ? 'primary' : 'disabled'} icon={Plus} style={{ height: 48 }} onClick={add}>
            {sel.length ? `Ajouter ${motsLabel(sel.length)}` : 'Choisis des mots'}
          </Btn>
        </BottomBar>
      )}
    </>
  )
}
