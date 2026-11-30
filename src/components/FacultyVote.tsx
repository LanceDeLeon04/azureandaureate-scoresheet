import { useEffect, useState, type ReactNode } from 'react'
import { facultyInfo, facultyVote, type FacultyInfo } from '../lib/api'
import { Avatar } from './Photo'

type Cand = FacultyInfo['candidates'][number]

function Header({ sub }: { sub?: string }) {
  return (
    <header className="fv-banner">
      <img className="fv-seal" src="/SCSLogo.png" alt="SCS School of Computer Studies seal" />
      <p className="fv-kicker">SCS Student Council · General Assembly 2026</p>
      <h1 className="fv-title">Mr. &amp; Ms. SCS 2026</h1>
      <div className="fv-orn" aria-hidden>
        <i />
        <span>◆</span>
        <i />
      </div>
      <p className="fv-award">Faculty Choice Award</p>
      {sub && <p className="fv-sub">{sub}</p>}
    </header>
  )
}

function Shell({ children, sub }: { children: ReactNode; sub?: string }) {
  return (
    <div className="fv-page">
      <Header sub={sub} />
      <main className="fv-main">{children}</main>
      <footer className="fv-foot">Official ballot · SCS Student Council · Each faculty member may vote once</footer>
    </div>
  )
}

function Pick({ step, title, cands, photos, value, onChange }: { step: number; title: string; cands: Cand[]; photos: Record<string, string>; value: string; onChange: (id: string) => void }) {
  return (
    <section className="fv-section">
      <div className="fv-section-head">
        <span className="fv-step">{value ? '✓' : step}</span>
        <div>
          <h2>{title}</h2>
          <p>Select one candidate</p>
        </div>
      </div>
      {cands.length === 0 ? (
        <p className="muted">No candidates available.</p>
      ) : (
        <div className="fv-grid" role="radiogroup" aria-label={title}>
          {cands.map((c) => (
            <button key={c.id} type="button" role="radio" aria-checked={value === c.id} className={`fv-card ${value === c.id ? 'on' : ''}`} onClick={() => onChange(c.id)}>
              <span className="fv-no">{c.number}</span>
              <span className="fv-check" aria-hidden>✓</span>
              <Avatar src={photos[c.id]} name={c.name} shape="portrait" size={104} className="fv-photo" />
              <span className="fv-name">{c.name}</span>
              <span className="fv-meta">{[c.program, c.year_level].filter(Boolean).join(' · ') || ' '}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

function Summary({ label, c, photo }: { label: string; c?: Cand; photo?: string }) {
  return (
    <div className="fv-sum">
      <Avatar src={photo} name={c?.name ?? '—'} shape="portrait" size={52} />
      <div>
        <span className="fv-sum-label">{label}</span>
        <strong>{c ? `${c.gender === 'Mr' ? 'Mr.' : 'Ms.'} ${c.number} · ${c.name}` : 'Not selected'}</strong>
      </div>
    </div>
  )
}

export default function FacultyVote({ link }: { link: string }) {
  const [info, setInfo] = useState<FacultyInfo | null>(null)
  const [error, setError] = useState('')
  const [mister, setMister] = useState('')
  const [miss, setMiss] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [done, setDone] = useState<{ name: string; time: string } | null>(null)

  useEffect(() => {
    let live = true
    facultyInfo(link)
      .then((i) => live && setInfo(i))
      .catch((e) => live && setError(e instanceof Error ? e.message : String(e)))
    return () => {
      live = false
    }
  }, [link])

  async function submit() {
    if (!mister || !miss || busy) return
    setBusy(true)
    setError('')
    try {
      const r = await facultyVote(link, mister, miss)
      setConfirming(false)
      setDone({ name: r.faculty_name, time: new Date().toLocaleString('en-PH', { dateStyle: 'long', timeStyle: 'short' }) })
    } catch (e) {
      setConfirming(false)
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  if (done) {
    return (
      <Shell>
        <div className="fv-notice">
          <div className="fv-seal-ok" aria-hidden>✓</div>
          <h2>Thank you, {done.name}</h2>
          <p>Your Faculty Choice vote has been recorded. This link is now closed and cannot be used again.</p>
          <p className="fv-stamp">Submitted {done.time}</p>
        </div>
      </Shell>
    )
  }
  if (!info) {
    return (
      <Shell>
        {error ? (
          <div className="fv-notice bad">
            <h2>Link unavailable</h2>
            <p>{error}</p>
            <p className="fv-stamp">Please contact the SCS Student Council for a new voting link.</p>
          </div>
        ) : (
          <div className="fv-notice">
            <div className="spinner" aria-label="Loading" />
          </div>
        )}
      </Shell>
    )
  }
  if (info.used) {
    return (
      <Shell>
        <div className="fv-notice">
          <div className="fv-seal-ok muted" aria-hidden>✓</div>
          <h2>Vote already submitted</h2>
          <p>{info.faculty_name}, this link has already been used. Each faculty member may vote only once.</p>
        </div>
      </Shell>
    )
  }

  const mr = info.candidates.filter((c) => c.gender === 'Mr')
  const ms = info.candidates.filter((c) => c.gender === 'Ms')
  const photos = info.photos ?? {}
  const pick = (id: string) => info.candidates.find((c) => c.id === id)
  const ready = Boolean(mister && miss)

  return (
    <Shell sub={`Ballot for ${info.faculty_name}`}>
      <div className="fv-intro">
        <p>
          Dear <b>{info.faculty_name}</b>, please choose <b>one Mister</b> and <b>one Miss</b> for the Faculty Choice Award. Your vote is confidential, may be
          submitted <b>only once</b>, and cannot be changed afterwards.
        </p>
      </div>

      <Pick step={1} title="Faculty Choice · Mister" cands={mr} photos={photos} value={mister} onChange={setMister} />
      <Pick step={2} title="Faculty Choice · Miss" cands={ms} photos={photos} value={miss} onChange={setMiss} />

      {error && <div className="alert error">{error}</div>}

      <div className="fv-bar">
        <div className="fv-bar-inner">
          <div className="fv-bar-text">
            <strong>{ready ? 'Ready to submit' : `${(mister ? 1 : 0) + (miss ? 1 : 0)} of 2 selected`}</strong>
            <span>{ready ? 'Review your choices on the next step' : 'Choose one Mister and one Miss'}</span>
          </div>
          <button className="btn primary" disabled={!ready} onClick={() => setConfirming(true)}>
            Review &amp; submit
          </button>
        </div>
      </div>

      {confirming && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-label="Confirm your vote">
          <div className="modal fv-confirm">
            <h3>Confirm your vote</h3>
            <p className="muted">Please review your selections. Once submitted, your vote is final.</p>
            <Summary label="Mister" c={pick(mister)} photo={photos[mister]} />
            <Summary label="Miss" c={pick(miss)} photo={photos[miss]} />
            <div className="modal-actions">
              <button className="btn" disabled={busy} onClick={() => setConfirming(false)}>
                Go back
              </button>
              <button className="btn primary" disabled={busy} onClick={() => void submit()}>
                {busy ? 'Submitting…' : 'Submit final vote'}
              </button>
            </div>
          </div>
        </div>
      )}
    </Shell>
  )
}
