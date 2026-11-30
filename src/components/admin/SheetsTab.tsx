import { useState } from 'react'
import { adminReopen } from '../../lib/api'
import { ROUNDS, SEGMENTS, SEGMENT_ORDER, type SegmentId, candNo } from '../../lib/config'
import { fmt, getCriterion, judgeSegmentScore, roundScope } from '../../lib/scoring'
import type { AdminCtx } from '../adminTypes'
import { Empty, Pill, Tabs } from '../ui'
import { useDialog } from '../Dialog'

export default function SheetsTab({ ctx }: { ctx: AdminCtx }) {
  const dialog = useDialog()
  const { snap, idx, cands, token, run } = ctx
  const [judgeId, setJudgeId] = useState<string>(snap.judges[0]?.id ?? '')
  const [seg, setSeg] = useState<SegmentId>('production')

  const judge = snap.judges.find((j) => j.id === judgeId) ?? snap.judges[0]
  if (!judge) return <Empty>No judges yet. Create judge keys first.</Empty>

  const def = SEGMENTS[seg]
  const round = def.round
  const scope = roundScope(round, cands)
  const submitted = snap.submissions.find((s) => s.judge_id === judge.id && s.round === round)

  return (
    <div className="stack">
      <div className="card-head no-print">
        <label className="field inline">
          <span>Judge</span>
          <select value={judge.id} onChange={(e) => setJudgeId(e.target.value)}>
            {snap.judges.map((j) => (
              <option key={j.id} value={j.id}>
                {j.name}
                {j.is_active ? '' : ' (inactive)'}
              </option>
            ))}
          </select>
        </label>
        <button className="btn" onClick={() => window.print()}>Print sheet</button>
      </div>

      <Tabs
        tabs={SEGMENT_ORDER.map((id) => ({ id, label: SEGMENTS[id].short, group: ROUNDS[SEGMENTS[id].round].label }))}
        value={seg}
        onChange={setSeg}
        className="no-print"
      />

      <section className="card">
        <div className="card-head">
          <div>
            <h3>
              {judge.name} — {def.label}
            </h3>
            <p className="muted tiny">Raw 0–10 criterion scores; segment score = average × 10 (out of 100).</p>
          </div>
          <div className="head-actions no-print">
            {submitted ? (
              <>
                <Pill tone="good">Submitted {new Date(submitted.submitted_at).toLocaleString()}</Pill>
                <button className="btn sm" onClick={async () => (await dialog({ title: `Reopen ${ROUNDS[round].label}?`, message: `${judge.name} will be able to edit this sheet again.`, confirmLabel: 'Reopen' })) && void run(() => adminReopen(token, judge.id, round))}>
                  Reopen for editing
                </button>
              </>
            ) : (
              <Pill>Not submitted</Pill>
            )}
          </div>
        </div>

        {scope.length === 0 ? (
          <Empty>No candidates in scope for this segment.</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>No.</th>
                  <th>Candidate</th>
                  {def.criteria.map((c) => (
                    <th key={c.id} className="num-col">
                      {c.label}
                    </th>
                  ))}
                  <th className="num-col">Segment /100</th>
                </tr>
              </thead>
              <tbody>
                {scope.map((c) => (
                  <tr key={c.id}>
                    <td>{candNo(c)}</td>
                    <td>
                      {c.name} <span className="muted tiny">{c.gender === 'Mr' ? 'Mr.' : 'Ms.'}</span>
                    </td>
                    {def.criteria.map((cr) => (
                      <td key={cr.id} className="num-col">
                        {fmt(getCriterion(idx, judge.id, c.id, seg, cr.id), 1)}
                      </td>
                    ))}
                    <td className="num-col strong">{fmt(judgeSegmentScore(idx, judge.id, c.id, seg))}</td>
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
