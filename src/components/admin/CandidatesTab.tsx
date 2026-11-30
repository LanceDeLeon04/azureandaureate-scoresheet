import { candNo } from '../../lib/config'
import { useState } from 'react'
import { adminDeleteCandidate, adminSaveCandidate, adminSetPhoto } from '../../lib/api'
import type { Gender } from '../../lib/config'
import type { Candidate } from '../../lib/types'
import type { AdminCtx } from '../adminTypes'
import { Avatar, PhotoField } from '../Photo'
import { Empty, Pill } from '../ui'
import { useDialog } from '../Dialog'

interface Form {
  id?: string
  number: string
  name: string
  gender: Gender
  program: string
  year_level: string
  /** undefined = leave unchanged, null = remove, string = new cropped photo (data URL) */
  photo?: string | null
}

const blank = (n: number): Form => ({ number: String(n), name: '', gender: 'Mr', program: '', year_level: '' })

export default function CandidatesTab({ ctx }: { ctx: AdminCtx }) {
  const { cands, token, run, photos } = ctx
  const dialog = useDialog()
  const nextNoFor = (g: Gender) => (cands.filter((c) => c.gender === g).reduce((m, c) => Math.max(m, c.number), 0) || 0) + 1
  const [form, setForm] = useState<Form>(blank(nextNoFor('Mr')))
  const editing = Boolean(form.id)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const number = parseInt(form.number, 10)
    if (!form.name.trim() || Number.isNaN(number)) return
    const ok = await run(async () => {
      const id = await adminSaveCandidate(token, { id: form.id, number, name: form.name, gender: form.gender, program: form.program, year_level: form.year_level })
      if (form.photo !== undefined) await adminSetPhoto(token, 'candidate', id, form.photo)
    })
    if (ok) setForm({ ...blank(number + 1), gender: form.gender })
  }

  function edit(c: Candidate) {
    setForm({ id: c.id, number: String(c.number), name: c.name, gender: c.gender, program: c.program ?? '', year_level: c.year_level ?? '' })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="stack">
      <section className="card">
        <h3>{editing ? 'Edit candidate' : 'Add candidate'}</h3>
        <form className="grid-form" onSubmit={save}>
          <div className="field">
            <span>Photo</span>
            <PhotoField
              shape="portrait"
              size={64}
              name={form.name}
              value={form.photo === undefined ? (form.id ? photos.candidates[form.id] : null) : form.photo}
              onChange={(d) => setForm({ ...form, photo: d })}
            />
          </div>
          <label className="field">
            <span>No.</span>
            <input type="number" min={1} value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} />
          </label>
          <label className="field grow">
            <span>Full name</span>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Candidate name" />
          </label>
          <label className="field">
            <span>Category</span>
            <select value={form.gender} onChange={(e) => {
              const g = e.target.value as Gender
              setForm({ ...form, gender: g, number: form.id ? form.number : String(nextNoFor(g)) })
            }}>
              <option value="Mr">Mr. SCS</option>
              <option value="Ms">Ms. SCS</option>
            </select>
          </label>
          <label className="field">
            <span>Program</span>
            <select value={form.program} onChange={(e) => setForm({ ...form, program: e.target.value })}>
              <option value="">—</option>
              <option value="BSIT">BSIT</option>
              <option value="BSIS">BSIS</option>
              <option value="BSCS">BSCS</option>
              <option value="Other">Other</option>
            </select>
          </label>
          <label className="field">
            <span>Year</span>
            <select value={form.year_level} onChange={(e) => setForm({ ...form, year_level: e.target.value })}>
              <option value="">—</option>
              {['1st year', '2nd year', '3rd year', '4th year'].map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </label>
          <div className="form-actions">
            <button className="btn primary" disabled={!form.name.trim()}>
              {editing ? 'Save changes' : 'Add candidate'}
            </button>
            {editing && (
              <button type="button" className="btn" onClick={() => setForm(blank(nextNoFor('Mr')))}>
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="card">
        <h3>Candidates ({cands.length})</h3>
        {cands.length === 0 ? (
          <Empty>No candidates yet. The rulebook specifies 10 candidates (individually scored, ranked separately as Mr. and Ms.).</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>No.</th>
                  <th>Photo</th>
                  <th>Name</th>
                  <th>Category</th>
                  <th>Program</th>
                  <th>Year</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {cands.map((c) => (
                  <tr key={c.id}>
                    <td>{candNo(c)}</td>
                    <td><Avatar src={photos.candidates[c.id]} name={c.name} shape="portrait" size={36} /></td>
                    <td>{c.name}</td>
                    <td>{c.gender === 'Mr' ? 'Mr. SCS' : 'Ms. SCS'}</td>
                    <td>{c.program ?? '—'}</td>
                    <td>{c.year_level ?? '—'}</td>
                    <td>{c.is_finalist ? <Pill tone="gold">Finalist</Pill> : <Pill>Round 1</Pill>}</td>
                    <td className="actions">
                      <button className="btn sm" onClick={() => edit(c)}>
                        Edit
                      </button>
                      <button
                        className="btn sm danger"
                        onClick={async () => (await dialog({ title: `Delete ${c.name}?`, message: 'This also deletes every score for this candidate. It cannot be undone.', confirmLabel: 'Delete', danger: true })) && void run(() => adminDeleteCandidate(token, c.id))}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
