import { useState } from 'react'
import { adminSetVotes } from '../../lib/api'
import type { Gender, SegmentId } from '../../lib/config'
import { fmt, rankSegment } from '../../lib/scoring'
import type { Candidate } from '../../lib/types'
import type { AdminCtx } from '../adminTypes'
import { Empty, Pill } from '../ui'

interface AwardDef {
  name: string
  set: string
  source: string
  seg?: SegmentId
  finalistsOnly?: boolean
  votes?: 'people_choice_votes' | 'faculty_choice_votes'
}

const AWARDS: AwardDef[] = [
  { name: 'Best in Production Number', set: '1st set · 2:25 PM', source: 'Production score', seg: 'production' },
  { name: "People's Choice Award", set: '1st set · 2:25 PM', source: 'Online votes (closed Nov 30)', votes: 'people_choice_votes' },
  { name: 'Photogenic Award', set: '2nd set · 3:20 PM', source: 'Pictorial (judges’ photogenic score)', seg: 'photogenic' },
  { name: 'Best in Casual Wear', set: '2nd set · 3:20 PM', source: 'Casual Wear score', seg: 'casual' },
  { name: 'Faculty Choice Award', set: '2nd set · 3:20 PM', source: 'Faculty in attendance (enter tally)', votes: 'faculty_choice_votes' },
  { name: 'Best in Formal Wear', set: 'Last set · 5:10 PM', source: 'Formal Wear score', seg: 'formal' },
  { name: 'Most Eloquent', set: 'Last set · 5:10 PM', source: 'Q&A score (finalists)', seg: 'qa', finalistsOnly: true },
]

function VoteInput({ ctx, c }: { ctx: AdminCtx; c: Candidate }) {
  const [p, setP] = useState(String(c.people_choice_votes ?? 0))
  const [f, setF] = useState(String(c.faculty_choice_votes ?? 0))
  const dirty = p !== String(c.people_choice_votes ?? 0) || f !== String(c.faculty_choice_votes ?? 0)
  return (
    <tr>
      <td>{c.number}</td>
      <td>{c.name}</td>
      <td>{c.gender === 'Mr' ? 'Mr.' : 'Ms.'}</td>
      <td>
        <input className="vote" type="number" min={0} value={p} onChange={(e) => setP(e.target.value)} />
      </td>
      <td>
        <input className="vote" type="number" min={0} value={f} onChange={(e) => setF(e.target.value)} />
      </td>
      <td>
        <button
          className="btn sm"
          disabled={!dirty}
          onClick={() => void ctx.run(() => adminSetVotes(ctx.token, c.id, parseInt(p, 10) || 0, parseInt(f, 10) || 0))}
        >
          Save
        </button>
      </td>
    </tr>
  )
}

export default function AwardsTab({ ctx }: { ctx: AdminCtx }) {
  const { cands, idx, judges } = ctx
  const genders: Gender[] = ['Mr', 'Ms']

  function winners(a: AwardDef, g: Gender): { name: string; detail: string; tie: boolean } | null {
    const pool = cands.filter((c) => c.gender === g && (!a.finalistsOnly || c.is_finalist))
    if (!pool.length) return null
    if (a.seg) {
      const rows = rankSegment(idx, judges, pool, a.seg)
      const top = rows[0]
      if (!top || top.score === null) return null
      return { name: top.cand.name, detail: `${fmt(top.score)} avg`, tie: rows[1]?.score != null && Math.abs(rows[1].score - top.score) < 1e-6 }
    }
    const key = a.votes!
    const sorted = [...pool].sort((x, y) => (y[key] ?? 0) - (x[key] ?? 0))
    const top = sorted[0]
    if (!top || (top[key] ?? 0) === 0) return null
    return { name: top.name, detail: `${top[key]} votes`, tie: sorted[1] !== undefined && (sorted[1][key] ?? 0) === (top[key] ?? 0) }
  }

  return (
    <div className="stack">
      <div className="card-head no-print">
        <h3>Special awards</h3>
        <button className="btn" onClick={() => window.print()}>Print</button>
      </div>
      <div className="scale-note">
        Segment awards are computed from the judges’ segment averages and are shown separately for the Mr. and Ms. categories. Enter the People’s Choice and
        Faculty Choice tallies below. Rankings update live.
      </div>

      <section className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Award</th>
                <th>Set</th>
                <th>Basis</th>
                <th>Mr. winner</th>
                <th>Ms. winner</th>
              </tr>
            </thead>
            <tbody>
              {AWARDS.map((a) => (
                <tr key={a.name}>
                  <td className="strong">{a.name}</td>
                  <td className="muted">{a.set}</td>
                  <td className="muted">{a.source}</td>
                  {genders.map((g) => {
                    const w = winners(a, g)
                    return (
                      <td key={g}>
                        {w ? (
                          <>
                            {w.name} <span className="muted tiny">({w.detail})</span> {w.tie && <Pill tone="warn">tie</Pill>}
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card no-print">
        <h3>Vote tallies</h3>
        {cands.length === 0 ? (
          <Empty>Add candidates first.</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>No.</th>
                  <th>Candidate</th>
                  <th>Cat.</th>
                  <th>People’s Choice votes</th>
                  <th>Faculty Choice votes</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {cands.map((c) => (
                  <VoteInput key={`${c.id}-${c.people_choice_votes}-${c.faculty_choice_votes}`} ctx={ctx} c={c} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
