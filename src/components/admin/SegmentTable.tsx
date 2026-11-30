import { SEGMENTS, type Gender, type SegmentId, candNo } from '../../lib/config'
import { fmt, rankSegment } from '../../lib/scoring'
import type { Candidate } from '../../lib/types'
import type { AdminCtx } from '../adminTypes'
import { Empty, Pill, rankMedal } from '../ui'
import { Avatar } from '../Photo'

/** Per-judge breakdown for one segment, for one category (Mr. / Ms.). */
export default function SegmentTable({
  ctx,
  seg,
  group,
  gender,
  highlightTop = 0,
}: {
  ctx: AdminCtx
  seg: SegmentId
  group: Candidate[]
  gender: Gender
  highlightTop?: number
}) {
  const rows = rankSegment(ctx.idx, ctx.judges, group, seg)
  if (!rows.length) return <Empty>No {gender === 'Mr' ? 'Mr.' : 'Ms.'} candidates{seg === 'qa' || seg === 'posture' ? ' in the finals yet' : ''}.</Empty>
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>No.</th>
            <th>Candidate</th>
            {ctx.judges.map((j) => (
              <th key={j.id} className="num-col" title={j.name}>
                {j.name.split(' ')[0]}
              </th>
            ))}
            <th className="num-col">Average ({SEGMENTS[seg].short})</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.cand.id} className={i < highlightTop && r.score !== null ? 'hl' : ''}>
              <td>{r.score === null ? '—' : rankMedal(r.rank)}</td>
              <td>{candNo(r.cand)}</td>
              <td>
                <span className="name-cell"><Avatar src={ctx.photos.candidates[r.cand.id]} name={r.cand.name} size={28} />{r.cand.name} {r.tied && <Pill tone="warn">tie</Pill>}</span>
              </td>
              {ctx.judges.map((j) => (
                <td key={j.id} className="num-col">
                  {fmt(r.perJudge[j.id])}
                </td>
              ))}
              <td className="num-col strong">{fmt(r.score)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
