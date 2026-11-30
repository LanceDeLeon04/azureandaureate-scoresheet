import { useMemo, useState } from 'react'
import { R1_WEIGHTS, R2_WEIGHTS, SEGMENTS, TITLES, type Gender, candNo } from '../../lib/config'
import { fmt, judgeWeightedTotal, mean, rankRound2 } from '../../lib/scoring'
import type { AdminCtx } from '../adminTypes'
import { Empty, Pill, Tabs, rankMedal } from '../ui'
import SegmentTable from './SegmentTable'
import { Avatar } from '../Photo'

type Sub = 'overall' | 'qa' | 'posture'

export default function Round2Tab({ ctx }: { ctx: AdminCtx }) {
  const { cands, idx, judges } = ctx
  const [sub, setSub] = useState<Sub>('overall')
  const genders: Gender[] = ['Mr', 'Ms']

  // Round 1 totals are used ONLY as the last tie-breaker (they are not carried over into the score).
  const r1Totals = useMemo(() => {
    const m = new Map<string, number | null>()
    for (const c of cands) {
      const vals = judges.map((j) => judgeWeightedTotal(idx, j.id, c.id, R1_WEIGHTS)).filter((x): x is number => x !== null)
      m.set(c.id, mean(vals))
    }
    return m
  }, [cands, idx, judges])

  const finalists = cands.filter((c) => c.is_finalist)

  return (
    <div className="stack">
      <div className="card-head no-print">
        <Tabs
          tabs={[
            { id: 'overall' as Sub, label: 'Final standings' },
            { id: 'qa' as Sub, label: `Q&A ${R2_WEIGHTS.qa}%` },
            { id: 'posture' as Sub, label: `Posture & Elegance ${R2_WEIGHTS.posture}%` },
          ]}
          value={sub}
          onChange={setSub}
        />
        <button className="btn" onClick={() => window.print()}>Print</button>
      </div>

      <div className="scale-note">
        Round 2 = Question &amp; Answer {R2_WEIGHTS.qa}% + Posture &amp; Elegance {R2_WEIGHTS.posture}%. Round 1 scores are <b>not</b> carried over. Ties are broken by the
        best average of the judges’ ranks in Q&amp;A, then by the Round 1 total.
      </div>

      {finalists.length === 0 && <Empty>No finalists yet. Advance the Top 3 per category from the Round 1 tab.</Empty>}

      {finalists.length > 0 &&
        genders.map((g) => {
          const group = finalists.filter((c) => c.gender === g)
          return (
            <section key={g} className="card">
              <h3>{g === 'Mr' ? 'Mr. Aurum 2026 — finalists' : 'Miss Aureate 2026 — finalists'}</h3>
              {sub !== 'overall' ? (
                <SegmentTable ctx={ctx} seg={sub} group={group} gender={g} highlightTop={1} />
              ) : group.length === 0 ? (
                <Empty>No finalists in this category.</Empty>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>No.</th>
                        <th>Candidate</th>
                        <th className="num-col">{SEGMENTS.qa.short}</th>
                        <th className="num-col">{SEGMENTS.posture.short}</th>
                        <th className="num-col">Total</th>
                        <th className="num-col" title="Average judge rank in Q&A (tie-breaker)">Q&amp;A avg rank</th>
                        <th className="num-col" title="Round 1 total — last tie-breaker only">R1 total</th>
                        <th>Title</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rankRound2(idx, judges, group, r1Totals, TITLES[g]).map((r) => (
                        <tr key={r.cand.id} className={r.rank === 1 && r.total !== null ? 'hl' : ''}>
                          <td>{r.total === null ? '—' : rankMedal(r.rank)}</td>
                          <td>{candNo(r.cand)}</td>
                          <td>
                            <span className="name-cell"><Avatar src={ctx.photos.candidates[r.cand.id]} name={r.cand.name} size={28} />{r.cand.name} {r.tied && <Pill tone="warn">tie</Pill>}</span>
                          </td>
                          <td className="num-col">{fmt(r.qa)}</td>
                          <td className="num-col">{fmt(r.posture)}</td>
                          <td className="num-col strong">{fmt(r.total)}</td>
                          <td className="num-col">{fmt(r.avgRank)}</td>
                          <td className="num-col muted">{fmt(r.r1Total)}</td>
                          <td>{r.title ? <Pill tone="gold">{r.title}</Pill> : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )
        })}
    </div>
  )
}
