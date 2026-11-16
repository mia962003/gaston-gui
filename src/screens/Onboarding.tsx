import { useState, type ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'
import panda from '../assets/panda.svg'
import { Btn, Card, RoundBtn, Switch } from '../ui/kit'
import { saveSettings, DEFAULT_SETTINGS, type Level, type Settings } from '../db'
import { enableReminder } from '../reminders'
import { NAME } from '../config'

const THEMES = ['Sport', 'Culture', 'Cinéma', 'Musique', 'Tech', 'Science', 'Jeux vidéo', 'Cuisine', 'Voyage', 'Mode', 'Humour', 'Actualité', 'Nature', 'Histoire', 'Séries', 'Politique', 'Art', 'Littérature', 'Photo', 'Économie', 'Santé', 'Animaux', 'Fête', 'Design', 'Psychologie', 'Écologie', 'Foot', 'Danse', 'Voitures']
const LEVELS: [Level, string, string][] = [
  ['A1', 'Je débute', 'Quelques mots, des phrases simples'],
  ['A2', 'Je me débrouille', "Je comprends l'essentiel au quotidien"],
  ['B1', 'Je suis à l’aise', 'Je lis des posts et des articles faciles'],
  ['B2+', 'Je veux affiner', 'Séries, romans, argot : je veux tout'],
]
const RHYTHMS: Settings['minutes'][] = [5, 10, 20]

function Option({ badge, title, sub, on, onClick }: { badge: string; title: string; sub: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onClick}
      style={{ width: '100%', marginTop: 12, borderRadius: 22, padding: 16, display: 'flex', alignItems: 'center', gap: 16, textAlign: 'left', transition: 'background .2s, box-shadow .2s',
        background: on ? 'var(--t50)' : '#fff', boxShadow: on ? 'inset 0 0 0 1.5px var(--blue)' : 'inset 0 0 0 1px var(--line)' }}>
      <span style={{ width: 44, height: 44, borderRadius: 12, display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 15, flex: 'none', transition: 'background .2s',
        background: on ? 'var(--blue)' : 'var(--t50)', color: on ? '#fff' : 'var(--navy)' }}>{badge}</span>
      <span><b style={{ display: 'block', fontWeight: 600 }}>{title}</b><span style={{ fontSize: 13, color: 'var(--muted)' }}>{sub}</span></span>
    </button>
  )
}

function Pill({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      style={{ height: 40, padding: '0 14px', borderRadius: 999, fontSize: 15, fontWeight: on ? 600 : 500, transition: 'background .2s, box-shadow .2s',
        background: on ? 'var(--t50)' : '#fff', color: on ? 'var(--navy)' : 'var(--ink2)', boxShadow: on ? 'inset 0 0 0 1.5px var(--blue)' : 'inset 0 0 0 1px var(--line)' }}>{label}</button>
  )
}

export function Onboarding({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(1)
  const [dir, setDir] = useState<'fwd' | 'back'>('fwd')
  const [from, setFrom] = useState(0)
  const [level, setLevel] = useState<Level | null>(null)
  const [themes, setThemes] = useState<string[]>([])
  const [minutes, setMinutes] = useState<Settings['minutes'] | null>(null)
  const [reminder, setReminder] = useState(DEFAULT_SETTINGS.reminder)

  const go = (n: number) => { setDir(n > step ? 'fwd' : 'back'); setFrom(step); setStep(n) }
  const skip = () => go(5)
  const finish = async () => {
    // asks for notifications now (it needs this tap); no permission, no reminder
    const on = reminder.on && await enableReminder(reminder.time) === 'ok'
    await saveSettings({ onboarded: true, level: level ?? 'A2', themes, minutes: minutes ?? 10, reminder: { ...reminder, on } })
    onDone()
  }
  const toggle = (t: string) => setThemes(s => s.includes(t) ? s.filter(x => x !== t) : [...s, t])

  const header = (
    <div style={{ display: 'grid', gridTemplateColumns: '64px 1fr 64px', alignItems: 'center', padding: 'var(--top) 20px 0', flex: 'none' }}>
      <RoundBtn label="Retour" icon={ChevronLeft} onClick={() => go(step - 1)} />
      <div style={{ justifySelf: 'center', width: 120, height: 6, borderRadius: 999, background: 'var(--t100)', overflow: 'hidden' }}>
        <i style={{ display: 'block', height: '100%', width: `${(step - 1) * 25}%`, background: 'var(--navy)', borderRadius: 999, transition: 'width .5s var(--ease)' }} />
      </div>
      <button type="button" onClick={skip} style={{ justifySelf: 'end', height: 44, padding: '0 8px', fontSize: 15, fontWeight: 600, color: 'var(--muted)' }}>Passer</button>
    </div>
  )

  // steps 2 to 4: the header and the button stay put, only the middle slides
  const middle: Record<number, { title: string; sub: string; ready: boolean; body: ReactNode }> = {
    2: {
      title: 'Tu en es où en français\u00a0?', sub: 'On ajuste les posts et les articles à ton niveau.', ready: !!level,
      body: <div role="radiogroup" style={{ marginTop: -12 }}>{LEVELS.map(([b, t, s]) => <Option key={b} badge={b} title={t} sub={s} on={level === b} onClick={() => setLevel(b)} />)}</div>,
    },
    3: {
      title: 'Qu’est-ce qui te plaît\u00a0?', sub: 'Choisis au moins 3 thèmes. Les posts et les articles qui en parlent passeront en premier.', ready: themes.length >= 3,
      body: <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{THEMES.map(t => <Pill key={t} label={t} on={themes.includes(t)} onClick={() => toggle(t)} />)}</div>,
    },
    4: {
      title: 'Tu as combien de temps par jour\u00a0?', sub: 'Tu pourras le changer quand tu veux.', ready: !!minutes,
      body: <>
        <div role="radiogroup" style={{ marginTop: -12 }}>
          {RHYTHMS.map(m => <Option key={m} badge={String(m)} title={`${m} min`} sub={`${m} nouveaux mots par jour`} on={minutes === m} onClick={() => setMinutes(m)} />)}
        </div>
        <Card style={{ marginTop: 20, padding: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ flex: 1 }}><b style={{ display: 'block', fontWeight: 600 }}>Rappel quotidien</b><span style={{ fontSize: 13, color: 'var(--muted)' }}>Une notification pour garder ta série</span></span>
            <input type="time" aria-label="Heure du rappel" value={reminder.time} onChange={e => setReminder(r => ({ ...r, time: e.target.value || r.time }))}
              className="title" style={{ fontSize: 20, width: 96, flex: 'none', textAlign: 'center', color: 'var(--navy)', background: 'var(--t50)', borderRadius: 12, padding: '6px 8px', opacity: reminder.on ? 1 : .45 }} />
            <Switch label="Rappel quotidien" on={reminder.on} onChange={on => setReminder(r => ({ ...r, on }))} />
          </div>
        </Card>
      </>,
    },
  }

  if (step >= 2 && step <= 4) {
    const m = middle[step]
    return (
      <div key="steps" className={`layer ${from === 1 ? 'push-in' : from === 5 ? 'pop-in' : ''}`} style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {header}
        <div style={{ position: 'relative', flex: 1, minHeight: 0, overflow: 'hidden' }}>
          <div key={step} className={dir === 'fwd' ? 'push-in' : 'pop-in'} style={{ position: 'absolute', inset: 0, overflowY: 'auto', padding: '32px 20px 32px', background: 'var(--bg)' }}>
            <h1 className="h1">{m.title}</h1>
            <p style={{ fontSize: 17, color: 'var(--ink2)', marginTop: 12 }}>{m.sub}</p>
            <div style={{ marginTop: 24 }}>{m.body}</div>
          </div>
        </div>
        <div style={{ flex: 'none', padding: '0 20px calc(52px + var(--bottom))' }}>
          <Btn kind={m.ready ? 'primary' : 'disabled'} onClick={() => go(step + 1)}>Continuer</Btn>
        </div>
      </div>
    )
  }

  if (step === 1) {
    return (
      <div key="s1" className={`layer ${from === 2 ? 'pop-in' : ''}`}>
        <main style={{ minHeight: '100%', display: 'flex', flexDirection: 'column', padding: 'var(--top) 20px calc(52px + var(--bottom))' }}>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
            <img className="an-drop" src={panda} alt="Gaston" style={{ width: 190, marginBottom: 32 }} />
            <h1 className="h1 an-pop" style={{ fontSize: 32 }}>Salut, {NAME}.</h1>
            <p className="an-up" style={{ animationDelay: '1s', fontSize: 17, color: 'var(--ink2)', marginTop: 14, maxWidth: 310 }}>
              Ici, tu lis du vrai français, tu gardes les mots qui te manquent et tu les révises quelques minutes par jour.
            </p>
          </div>
          <div className="an-up" style={{ animationDelay: '1.9s' }}><Btn onClick={() => go(2)}>Commencer</Btn></div>
        </main>
      </div>
    )
  }

  const m = minutes ?? 10
  const themeText = themes.length === 0 ? 'Tous' : themes.length <= 2 ? themes.join(', ') : `${themes.slice(0, 2).join(', ')}, +${themes.length - 2}`
  const row = (k: string, v: string, first = false) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '14px 0', borderTop: first ? undefined : '1px solid var(--line)' }}>
      <span style={{ color: 'var(--ink2)' }}>{k}</span><b style={{ fontWeight: 600, textAlign: 'right' }}>{v}</b>
    </div>
  )
  return (
    <div key="s5" className="layer push-in">
      <main style={{ minHeight: '100%', display: 'flex', flexDirection: 'column', padding: 'var(--top) 20px calc(52px + var(--bottom))' }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center' }}>
          <img className="an-drop" src={panda} alt="Gaston" style={{ width: 170, alignSelf: 'center', marginBottom: 28 }} />
          <h1 className="h1 an-pop">C’est prêt.</h1>
          <p className="an-up" style={{ animationDelay: '1s', fontSize: 17, color: 'var(--ink2)', marginTop: 10 }}>Voilà ce que tu as choisi. Tu peux tout changer dans ton profil.</p>
          <div className="an-up" style={{ animationDelay: '1.8s' }}>
            <Card style={{ marginTop: 32, padding: '6px 20px', textAlign: 'left' }}>
              {row('Par jour', `${m} min · ${m} nouveaux mots`, true)}
              {row('Rappel', reminder.on ? `Tous les jours à ${reminder.time}` : 'Désactivé')}
              {row('Thèmes', themeText)}
            </Card>
          </div>
        </div>
        <div className="an-up" style={{ animationDelay: '2.6s', marginTop: 24 }}><Btn onClick={finish}>Commencer</Btn></div>
      </main>
    </div>
  )
}
