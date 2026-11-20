import panda from '../assets/panda.svg'
import { Btn } from '../ui/kit'
import { saveSettings } from '../db'
import { NAME } from '../config'

// First launch: one welcome screen, then the guided tour inside the app.
// Level, rhythm and reminder keep their defaults and can be changed in Profil.
export function Onboarding({ onDone }: { onDone: () => void }) {
  const start = async () => {
    await saveSettings({ onboarded: true })
    onDone()
  }
  return (
    <div className="layer">
      <main style={{ minHeight: '100%', display: 'flex', flexDirection: 'column', padding: 'var(--top) 20px calc(52px + var(--bottom))' }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
          <img className="an-drop" src={panda} alt="Gaston" style={{ width: 190, marginBottom: 32 }} />
          <h1 className="h1 an-pop" style={{ fontSize: 26 }}>Salut, {NAME}.</h1>
          <p className="an-up" style={{ animationDelay: '1s', fontSize: 17, color: 'var(--ink2)', marginTop: 14, maxWidth: 310 }}>
            Ici, tu lis du vrai français, tu gardes les mots qui te manquent et tu les révises quelques minutes par jour.
          </p>
        </div>
        <div className="an-up" style={{ animationDelay: '1.9s' }}><Btn onClick={start}>Commencer</Btn></div>
      </main>
    </div>
  )
}
