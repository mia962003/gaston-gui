import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Clock3, Folder, Plus } from 'lucide-react'
import panda from '../assets/panda.svg'
import { db, defaultPackFor, wordKey } from '../db'
import { SheetFrame, useNav } from '../nav'
import { Btn, Pos, SpeakBtn, Translations } from '../ui/kit'
import { cardWord, firstEn, firstPt, lookup, type Hit, lookupPhrase } from '../dict'
import { ChoosePack, WordForm } from './WordSheets'
import { exampleFor } from '../examples'

const VERB_FORMS = ['participe', 'présent', 'imparfait', 'passé simple', 'futur', 'conditionnel', 'subjonctif', 'impératif']

// Adds a dictionary word to his cards, in the pack chosen (or the starter pack for its type)
// `context`: the sentence he found the word in (post or article); it becomes the card's example
export async function addFromDict(h: Hit, packId: string | null, context?: string) {
  const l = h.lemma
  const ex = context || l.m.find(m => m.x)?.x || l.b || await exampleFor(l.w)
  return db.words.add({ fr: cardWord(l), pos: l.p, pt: firstPt(l), en: firstEn(l), example: ex, packId, source: 'lire', createdAt: Date.now(), due: 0 })
}

export function useSaved(h: Hit) {
  return useLiveQuery(async () => {
    const k = wordKey(cardWord(h.lemma))
    return (await db.words.toArray()).find(w => wordKey(w.fr) === k) ?? null
  }, [h.lemma.w, h.lemma.p])
}

export function DefinitionSheet({ hit, typed, context }: { hit: Hit; typed?: string; context?: string }) {
  const nav = useNav()
  const { lemma: l, form } = hit
  const saved = useSaved(hit)
  const [packId, setPackId] = useState<string | null>(defaultPackFor(l.p))
  const [choosing, setChoosing] = useState(false)
  const pack = useLiveQuery(() => { const id = saved ? saved.packId : packId; return id ? db.packs.get(id) : undefined }, [saved?.packId, packId])
  if (saved === undefined) return null

  if (choosing) {
    return <ChoosePack title={`Choisir un pack pour «\u00a0${cardWord(l)}\u00a0»`} selected={saved ? saved.packId ?? null : packId} onPick={async id => {
      if (saved) { await db.words.update(saved.id!, { packId: id }); nav.toast('Tes modifications sont enregistrées.') } else setPackId(id)
      setChoosing(false)
    }} />
  }

  const isVerbForm = !!form && VERB_FORMS.some(v => form.t.includes(v))
  // nouns always with their article, to remember the gender ("la boulangerie", "les nappes")
  const title = form && !isVerbForm ? (l.p.startsWith('n.') && /pluriel/.test(form.t) ? `les ${form.w}` : form.w) : cardWord(l)
  const add = async () => { await addFromDict(hit, packId, context); nav.closeSheet(); nav.toast('Ce mot a été ajouté à tes cartes.') }

  return (
    <SheetFrame footer={saved
      ? <Btn kind="secondary" icon={Check} disabled>Déjà dans tes cartes</Btn>
      : <Btn icon={Plus} onClick={add}>Ajouter à mes cartes</Btn>}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div className="title" style={{ fontSize: 26, lineHeight: 1.2 }}>{title}</div><SpeakBtn text={title} audio={title === cardWord(l) ? l.a : undefined} />
      </div>
      <p style={{ marginTop: 2 }}>
        <Pos size={16}>{l.p}</Pos>
        {form && !isVerbForm && <span style={{ fontSize: 14, color: 'var(--muted)' }}> · forme de base : <b style={{ color: 'var(--ink2)' }}>{l.w}</b></span>}
      </p>
      <div style={{ height: 18 }} />
      {isVerbForm && (
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', background: 'var(--t50)', borderRadius: 16, padding: '12px 14px', marginBottom: 20 }}>
          <Clock3 size={20} color="var(--navy)" style={{ flex: 'none' }} />
          <p style={{ fontSize: 15, lineHeight: 1.45 }}>Dans le texte : <b style={{ fontWeight: 700 }}>{typed || form!.w}</b>{form!.t ? `, ${form!.t}` : ''}.</p>
        </div>
      )}
      {l.m.map((m, i) => (
        <div key={i} style={i ? { borderTop: '1px solid var(--line)', paddingTop: 20, marginTop: 20 } : undefined}>
          {(l.m.length > 1 || m.l) && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              {l.m.length > 1 && <span style={{ width: 22, height: 22, borderRadius: 999, background: 'var(--navy)', color: '#fff', fontSize: 12, fontWeight: 700, display: 'grid', placeItems: 'center', flex: 'none' }}>{i + 1}</span>}
              {m.l && <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>{m.l}</span>}
            </div>
          )}
          <Translations pt={m.pt.join(', ')} en={m.en.join(', ')} size={18} />
          {m.x && <div style={{ marginTop: 10, background: 'var(--bg)', borderRadius: 14, padding: '10px 14px', fontSize: 15, color: 'var(--ink2)' }}>{m.x}</div>}
        </div>
      ))}
      <button type="button" onClick={() => setChoosing(true)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--line)', fontSize: 14, color: 'var(--muted)', textAlign: 'left' }}>
        <Folder size={16} /><span>Pack : {pack?.name ?? 'aucun'}</span>
        <span style={{ marginLeft: 'auto', color: 'var(--navy)', fontWeight: 600 }}>{saved ? 'Changer' : 'Choisir'}</span>
      </button>
    </SheetFrame>
  )
}

// A word pressed while reading that isn't in the dictionary (slang, abbreviations...)
export function NotFoundSheet({ word }: { word: string }) {
  const nav = useNav()
  return (
    <SheetFrame footer={<>
      <Btn icon={Plus} onClick={() => nav.openSheet(<WordForm initial={{ fr: word }} />)}>Ajouter à la main</Btn>
      <Btn kind="secondary" style={{ marginTop: 12 }} onClick={nav.closeSheet}>Fermer</Btn>
    </>}>
      <div style={{ textAlign: 'center' }}>
        <img src={panda} alt="Gaston" style={{ width: 110, height: 100, margin: '0 auto' }} />
        <h2 className="title" style={{ fontSize: 20, lineHeight: 1.2, marginTop: 16, textWrap: 'balance' }}>Oups, je ne trouve pas ce mot</h2>
        <p className="ink2" style={{ marginTop: 8, lineHeight: 1.5 }}>«&nbsp;{word}&nbsp;» n’est pas dans mon dictionnaire. C’est sûrement de l’argot&nbsp;: demande à Mia ce que ça veut dire&nbsp;!</p>
      </div>
    </SheetFrame>
  )
}

// Opened by pressing a word while reading: finds it in the dictionary, lets him switch between homonyms
export function LookupSheet({ word, prev, context }: { word: string; prev?: string; context?: string }) {
  const [hits, setHits] = useState<Hit[] | null>(null)
  const [i, setI] = useState(0)
  useEffect(() => {
    if (/\s/.test(word.trim())) lookupPhrase(word).then(setHits) // several words pressed together
    else lookup(word).then(h => setHits(bestFirst(h, word, prev)))
  }, [word, prev])
  if (!hits) return <SheetFrame><div style={{ height: 160 }} /></SheetFrame>
  if (hits.length === 0) return <NotFoundSheet word={word} />
  return (
    <>
      {hits.length > 1 && (
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', margin: '-20px 0 16px', paddingBottom: 2, flex: 'none', scrollbarWidth: 'none' }}>
          {hits.map((h, k) => (
            <button key={k} type="button" onClick={() => setI(k)} aria-pressed={k === i}
              style={{ height: 32, padding: '0 12px', borderRadius: 999, flex: 'none', fontSize: 14, fontWeight: k === i ? 600 : 500, whiteSpace: 'nowrap', transition: 'background .2s',
                background: k === i ? 'var(--t50)' : '#fff', color: k === i ? 'var(--navy)' : 'var(--ink2)', boxShadow: k === i ? 'inset 0 0 0 1.5px var(--blue)' : 'inset 0 0 0 1px var(--line)' }}>
              {cardWord(h.lemma)} <i style={{ color: 'var(--muted)', fontWeight: 400 }}>{h.lemma.p}</i>
            </button>
          ))}
        </div>
      )}
      <DefinitionSheet key={i} hit={hits[i]} typed={word} context={context} />
    </>
  )
}

// Which reading to show first, from the word just before it:
// "les nappes" is the noun, "tu nappes" the verb. Without a clue, a plural noun beats
// the rare "tu" form of a verb, and otherwise the conjugated verb comes first ("il a raté").
const DETERMINERS = new Set('le la les l un une des du de d au aux mon ton son ma ta sa mes tes ses notre votre nos vos leurs ce cet cette ces quelques plusieurs chaque certains certaines tous toutes deux trois quatre cinq petits petites grands grandes beaux belles nouveaux nouvelles vieux autres'.split(' '))
const PRONOUNS = new Set('je j tu il elle on nous vous ils elles se s me m te t ne n y en qui'.split(' '))
function bestFirst(h: Hit[], word: string, prev?: string) {
  const p = (prev ?? '').toLowerCase().replace(/[’']/g, '')
  const isVerb = (x: Hit) => x.lemma.p.startsWith('v')
  const verbForm = (x: Hit) => !!x.form && isVerb(x)
  const pluralNoun = h.some(x => !isVerb(x) && /pluriel/.test(x.form?.t ?? '')) && /s$/i.test(word)
  const score = (x: Hit) => {
    if (DETERMINERS.has(p)) return isVerb(x) ? 1 : 0
    if (PRONOUNS.has(p)) return isVerb(x) ? 0 : 1
    if (pluralNoun) return isVerb(x) ? 1 : 0
    return verbForm(x) ? 0 : 1
  }
  return [...h].sort((a, b) => score(a) - score(b))
}
