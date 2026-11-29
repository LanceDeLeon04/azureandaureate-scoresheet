import { useEffect, useState } from 'react'
import { facultyInfo, facultyVote, type FacultyInfo } from '../lib/api'
import { Avatar } from './Photo'

type Cand = FacultyInfo['candidates'][number]

function Pick({ title, cands, photos, value, onChange }: { title: string; cands: Cand[]; photos: Record<string, string>; value: string; onChange: (id: string) => void }) {
  return (
    <section className="card">
      <h3>{title}</h3>
      {cands.length === 0 ? (
        <p className="muted">No candidates available.</p>
      ) : (
        <div className="fv-grid" role="radiogroup" aria-label={title}>
          {cands.map((c) => (
            <button key={c.id} type="button" role="radio" aria-checked={value === c.id} className={`fv-card ${value === c.id ? 'on' : ''}`} onClick={() => onChange(c.id)}>
              <Avatar src={photos[c.id]} name={c.name} shape="portrait" size={84} />
              <span className="fv-no">{c.number}</span>
              <span className="fv-name">{c.name}</span>
              <span className="muted tiny">{[c.program, c.year_level].filter(Boolean).join(' · ')}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

export default function FacultyVote({ link }: { link: string }) {
  const [info, setInfo] = useState<FacultyInfo | null>(null)
  const [error, setError] = useState('')
  const [mister, setMister] = useState('')
  const [miss, setMiss] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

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
      await facultyVote(link, mister, miss)
      setDone(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const shell = (body: React.ReactNode) => (
    <div className="fv-wrap">
      <div className="fv-head">
        <img src="/SCSLogo.png" alt="SCS seal" />
        <p className="eyebrow">Mr. &amp; Ms. SCS 2026 · Faculty Choice Award</p>
      </div>
      {body}
    </div>
  )

  if (done) {
    return shell(
      <div className="card center">
        <h2>Thank you{info ? `, ${info.faculty_name}` : ''}!</h2>
        <p className="muted">Your Faculty Choice vote has been recorded. This link can no longer be used.</p>
      </div>,
    )
  }
  if (!info) {
    return shell(error ? <div className="alert error">{error}</div> : <div className="spinner" aria-label="Loading" />)
  }
  if (info.used) {
    return shell(
      <div className="card center">
        <h2>Vote already submitted</h2>
        <p className="muted">{info.faculty_name}, this link has already been used. Each faculty member may vote only once.</p>
      </div>,
    )
  }

  const mr = info.candidates.filter((c) => c.gender === 'Mr')
  const ms = info.candidates.filter((c) => c.gender === 'Ms')
  const photos = info.photos ?? {}
  const nameOf = (id: string) => info.candidates.find((c) => c.id === id)?.name

  return shell(
    <div className="stack">
      <div className="card">
        <h2>Welcome, {info.faculty_name}</h2>
        <p className="muted">
          Choose <b>one Mister</b> and <b>one Miss</b> for the Faculty Choice Award. Your vote can be submitted only once and cannot be changed.
        </p>
      </div>
      <Pick title="Faculty Choice — Mister" cands={mr} photos={photos} value={mister} onChange={setMister} />
      <Pick title="Faculty Choice — Miss" cands={ms} photos={photos} value={miss} onChange={setMiss} />
      {error && <div className="alert error">{error}</div>}
      <div className="fv-submit">
        <p className="tiny muted">
          {mister && miss ? `Mister: ${nameOf(mister)} · Miss: ${nameOf(miss)}` : 'Select one Mister and one Miss to continue.'}
        </p>
        <button
          className="btn primary block"
          disabled={!mister || !miss || busy}
          onClick={() => {
            if (window.confirm(`Submit your vote?\n\nMister: ${nameOf(mister)}\nMiss: ${nameOf(miss)}\n\nThis cannot be undone.`)) void submit()
          }}
        >
          {busy ? 'Submitting…' : 'Submit my vote'}
        </button>
      </div>
    </div>,
  )
}
