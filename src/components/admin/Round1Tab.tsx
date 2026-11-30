import { useState } from 'react'
import { adminSetFinalists } from '../../lib/api'
import { ADVANCE_PER_CATEGORY, R1_WEIGHTS, SEGMENTS, type Gender, candNo } from '../../lib/config'
import { fmt, rankRound1, suggestedFinalists } from '../../lib/scoring'
import type { AdminCtx } from '../adminTypes'
import { Empty, Pill, Tabs, rankMedal } from '../ui'
import SegmentTable from './SegmentTable'
import { Avatar } from '../Photo'
import { useDialog } from '../Dialog'

type Sub = 'overall' | 'production' | 'casual' | 'formal'

export default function Round1Tab({ ctx }: { ctx: AdminCtx }) {
  const { cands, idx, judges, token, run } = ctx
  const dialog = useDialog()
  const [sub, setSub] = useState<Sub>('overall')
  const genders: Gender[] = ['Mr', 'Ms']
  const finalistIds = cands.filter((c) => c.is_finalist).map((c) => c.id)

  const toggleFinalist = (id: string, on: boolean) =>
    void run(() => adminSetFinalists(token, on ? [...finalistIds, id] : finalistIds.filter((x) => x !== id)))

  const advance = async () => {
    const ids = suggestedFinalists(idx, judges, cands)
    const incomplete = judges.some((j) => cands.some((c) => rankRound1(idx, [j], [c])[0].total === null))
    const ok = await dialog({
      title: 'Advance finalists to Round 2?',
      message: (
        <>
          <p>Top {ADVANCE_PER_CATEGORY} Mr. and Top {ADVANCE_PER_CATEGORY} Ms. will advance ({ids.length} finalists).</p>
          {incomplete && <p className="dialog-warn">Some judges have not finished Round 1 yet — rankings may change.</p>}
        </>
      ),
      confirmLabel: 'Advance',
    })
    if (ok) void run(() => adminSetFinalists(token, ids))
  }

  const tabs = [
    { id: 'overall' as Sub, label: 'Overall (weighted)' },
    { id: 'production' as Sub, label: `Production ${R1_WEIGHTS.production}%` },
    { id: 'formal' as Sub, label: `Business Formal ${R1_WEIGHTS.formal}%` },
    { id: 'casual' as Sub, label: `Casual ${R1_WEIGHTS.casual}%` },
  ]

  return (
    <div className="stack">
      <div className="card-head no-print">
        <Tabs tabs={tabs} value={sub} onChange={setSub} />
        <div className="head-actions">
          <button className="btn" onClick={() => window.print()}>Print</button>
          <button className="btn primary" onClick={advance} disabled={cands.length === 0}>
            Advance Top {ADVANCE_PER_CATEGORY} per category →
          </button>
        </div>
      </div>

      <div className="scale-note">
        Round 1 = Production {R1_WEIGHTS.production}% + Business Formal {R1_WEIGHTS.formal}% + Casual Wear {R1_WEIGHTS.casual}%. Ties for a Top&nbsp;3 slot are broken by
        higher Business Formal, then higher Casual Wear, then the best average of the judges’ ranks. Mr. and Ms. are ranked separately.
        {judges.length === 0 && ' (No active judges yet.)'}
      </div>

      {genders.map((g) => {
        const group = cands.filter((c) => c.gender === g)
        return (
          <section key={g} className="card">
            <h3>{g === 'Mr' ? 'Mr. SCS candidates' : 'Ms. SCS candidates'}</h3>
            {sub !== 'overall' ? (
              <SegmentTable ctx={ctx} seg={sub} group={group} gender={g} highlightTop={ADVANCE_PER_CATEGORY} />
            ) : group.length === 0 ? (
              <Empty>No candidates in this category.</Empty>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>No.</th>
                      <th>Candidate</th>
                      <th className="num-col">{SEGMENTS.production.short}</th>
                      <th className="num-col">{SEGMENTS.formal.short}</th>
                      <th className="num-col">{SEGMENTS.casual.short}</th>
                      <th className="num-col">Total</th>
                      <th className="num-col" title="Average of the judges’ ranks (tie-breaker)">Avg rank</th>
                      <th className="num-col">Judges</th>
                      <th className="no-print">Finalist</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rankRound1(idx, judges, group).map((r) => (
                      <tr key={r.cand.id} className={r.advancing ? 'hl' : ''}>
                        <td>{r.total === null ? '—' : rankMedal(r.rank)}</td>
                        <td>{candNo(r.cand)}</td>
                        <td>
                          <span className="name-cell"><Avatar src={ctx.photos.candidates[r.cand.id]} name={r.cand.name} size={28} />{r.cand.name} {r.tied && <Pill tone="warn">tie</Pill>}</span>
                        </td>
                        <td className="num-col">{fmt(r.production)}</td>
                        <td className="num-col">{fmt(r.formal)}</td>
                        <td className="num-col">{fmt(r.casual)}</td>
                        <td className="num-col strong">{fmt(r.total)}</td>
                        <td className="num-col">{fmt(r.avgRank, 2)}</td>
                        <td className="num-col">
                          {r.judgesComplete}/{judges.length}
                        </td>
                        <td className="no-print">
                          <label className="check">
                            <input type="checkbox" checked={r.cand.is_finalist} onChange={(e) => toggleFinalist(r.cand.id, e.target.checked)} />
                            {r.cand.is_finalist && <Pill tone="gold">In finals</Pill>}
                          </label>
                        </td>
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
