import panda from '../assets/panda.svg'

export function PandaCard({ title, text, extra }: { title?: string; text: string; extra?: string }) {
  // flat card with the panda on the left: first launch and "révisions faites"
  return (
    <div style={{ borderRadius: title ? 28 : 22, padding: title ? 20 : '16px 18px', display: 'flex', alignItems: 'center', gap: 16,
      background: title ? 'linear-gradient(160deg,#E2EAFF,#C4D4FF)' : '#E4EBFF' }}>
      <img src={panda} alt="Gaston" style={{ width: 72, height: 66, flex: 'none' }} />
      <div>
        {title && <h2 className="h2" style={{ fontSize: 18 }}>{title}</h2>}
        <p style={{ fontSize: title ? 15 : 16, lineHeight: title ? 1.45 : 1.4, color: title ? 'var(--ink2)' : 'var(--ink)', marginTop: title ? 6 : 0 }}>{text}</p>
        {extra && <p style={{ fontSize: 15, lineHeight: 1.4, color: 'var(--ink2)', marginTop: 4 }}>{extra}</p>}
      </div>
    </div>
  )
}

