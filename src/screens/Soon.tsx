import { TabHeader, SubHeader } from '../ui/kit'
import { useNav } from '../nav'

// Stand-in for screens built in the next steps of phase 1
export function SoonTab({ title, sub }: { title: string; sub?: string }) {
  return (
    <main className="page">
      <TabHeader title={title} sub={sub} />
      <p className="ink2">Cet écran arrive dans la prochaine version.</p>
    </main>
  )
}

export function SoonPage({ title }: { title: string }) {
  const nav = useNav()
  return (
    <main className="page no-tabs">
      <SubHeader title={title} onBack={nav.pop} />
      <p className="ink2" style={{ textAlign: 'center', marginTop: 24 }}>Cet écran arrive dans la prochaine version.</p>
    </main>
  )
}
