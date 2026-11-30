import type { ReactNode } from 'react'

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  className = '',
  fit = false,
}: {
  tabs: { id: T; label: ReactNode; badge?: ReactNode; group?: string }[]
  value: T
  onChange: (v: T) => void
  className?: string
  /** One-row layout that never scrolls: tabs share the width, grouped under small round labels. */
  fit?: boolean
}) {
  if (fit) {
    const blocks: { group?: string; items: typeof tabs }[] = []
    for (const t of tabs) {
      const last = blocks[blocks.length - 1]
      if (last && last.group === t.group) last.items.push(t)
      else blocks.push({ group: t.group, items: [t] })
    }
    return (
      <div className={`tabs fit ${className}`} role="tablist">
        {blocks.map((b, i) => (
          <div key={i} className="fit-block" style={{ flex: b.items.length }}>
            {b.group && <span className="fit-label">{b.group}</span>}
            <div className="fit-row">
              {b.items.map((t) => (
                <button key={t.id} role="tab" aria-selected={value === t.id} className={`tab ${value === t.id ? 'on' : ''}`} onClick={() => onChange(t.id)}>
                  <span className="fit-text">{t.label}</span>
                  {t.badge !== undefined && <span className="tab-badge">{t.badge}</span>}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    )
  }
  return (
    <div className={`tabs ${className}`} role="tablist">
      {tabs.map((t, i) => {
        const newGroup = t.group && t.group !== tabs[i - 1]?.group
        return (
          <span key={t.id} className="tab-wrap">
            {newGroup && <span className="tab-group">{t.group}</span>}
            <button role="tab" aria-selected={value === t.id} className={`tab ${value === t.id ? 'on' : ''}`} onClick={() => onChange(t.id)}>
              {t.label}
              {t.badge !== undefined && <span className="tab-badge">{t.badge}</span>}
            </button>
          </span>
        )
      })}
    </div>
  )
}

export function Pill({ tone = 'neutral', children }: { tone?: 'neutral' | 'good' | 'warn' | 'bad' | 'gold' | 'azure'; children: ReactNode }) {
  return <span className={`pill ${tone}`}>{children}</span>
}

export function ProgressBar({ have, need }: { have: number; need: number }) {
  const pct = need === 0 ? 0 : Math.min(100, Math.round((have / need) * 100))
  return (
    <div className="progress" title={`${have} / ${need}`}>
      <div className={`bar ${pct === 100 ? 'full' : ''}`} style={{ width: `${pct}%` }} />
      <span>
        {have}/{need}
      </span>
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>
}

export function TopBar({
  title,
  subtitle,
  right,
}: {
  title: string
  subtitle: string
  right: ReactNode
}) {
  return (
    <header className="topbar no-print">
      <div className="topbar-brand">
        <img className="topbar-logo" src="/SCSLogo.png" alt="SCS seal" />
        <div>
          <div className="topbar-title">{title}</div>
          <div className="topbar-sub">{subtitle}</div>
        </div>
      </div>
      <div className="topbar-right">{right}</div>
    </header>
  )
}

/** Pageant title banner shown at the top of the judge and admin screens. */
export function Hero({ kicker }: { kicker: string }) {
  return (
    <section className="hero no-print">
      <p className="hero-kicker">{kicker}</p>
      <h1 className="hero-title">Mr. &amp; Ms. SCS 2026</h1>
      <div className="hero-orn" aria-hidden>
        <i />
        <span>◆</span>
        <i />
      </div>
      <p className="hero-houses">
        <em>Azure</em> <small>&amp;</small> <strong>Aureate</strong>
      </p>
    </section>
  )
}

export function genderTitle(g: 'Mr' | 'Ms') {
  return g === 'Mr' ? 'Mr. SCS 2026 — Aurum' : 'Ms. SCS 2026 — Aureate'
}

export function rankMedal(rank: number) {
  return rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : String(rank)
}
