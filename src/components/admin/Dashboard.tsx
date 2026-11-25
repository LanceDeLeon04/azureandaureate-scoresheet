import { ROUNDS, type RoundId } from '../../lib/config'
import { adminSetSetting } from '../../lib/api'
import { judgeProgress } from '../../lib/scoring'
import type { AdminCtx } from '../adminTypes'
import { Pill, ProgressBar } from '../ui'
import { Avatar } from '../Photo'

export default function Dashboard({ ctx, goto }: { ctx: AdminCtx; goto: (t: string) => void }) {
  const { snap, idx, cands, token, run } = ctx
  const mr = cands.filter((c) => c.gender === 'Mr').length
  const ms = cands.filter((c) => c.gender === 'Ms').length
  const finalists = cands.filter((c) => c.is_finalist).length
  const activeJudges = snap.judges.filter((j) => j.is_active)
  const rounds = Object.keys(ROUNDS) as RoundId[]
  const isOpen = (r: RoundId) => snap.settings[ROUNDS[r].settingKey] === 'true'
  const submitted = (j: string, r: RoundId) => snap.submissions.some((s) => s.judge_id === j && s.round === r)

  return (
    <div className="stack">
      <div className="stat-grid">
        <button className="stat" onClick={() => goto('candidates')}>
          <span>Candidates</span>
          <b>{cands.length}</b>
          <small>
            {mr} Mr. · {ms} Ms.
          </small>
        </button>
        <button className="stat" onClick={() => goto('judges')}>
          <span>Active judges</span>
          <b>{activeJudges.length}</b>
          <small>{snap.judges.length - activeJudges.length} inactive</small>
        </button>
        <button className="stat" onClick={() => goto('round2')}>
          <span>Finalists</span>
          <b>{finalists}</b>
          <small>{finalists ? 'Round 2 ready' : 'Not announced yet'}</small>
        </button>
        <div className="stat">
          <span>Submitted sheets</span>
          <b>{snap.submissions.length}</b>
          <small>of {activeJudges.length * rounds.length} possible</small>
        </div>
      </div>

      <section className="card">
        <h3>Round controls</h3>
        <p className="muted">Judges can only enter or edit scores while a round is open.</p>
        <div className="toggle-row">
          {rounds.map((r) => (
            <label key={r} className="toggle">
              <input
                type="checkbox"
                checked={isOpen(r)}
                onChange={(e) => void run(() => adminSetSetting(token, ROUNDS[r].settingKey, String(e.target.checked)))}
              />
              <span className="track" />
              <span className="toggle-label">
                {ROUNDS[r].label} <Pill tone={isOpen(r) ? 'good' : 'neutral'}>{isOpen(r) ? 'Open' : 'Closed'}</Pill>
              </span>
            </label>
          ))}
        </div>
      </section>

      <section className="card">
        <h3>Judge progress</h3>
        {activeJudges.length === 0 ? (
          <p className="muted">No judges yet — create judge keys in the “Judges &amp; Keys” tab.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Judge</th>
                  {rounds.map((r) => (
                    <th key={r}>{ROUNDS[r].label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {activeJudges.map((j) => (
                  <tr key={j.id}>
                    <td><span className="name-cell"><Avatar src={ctx.photos.judges[j.id]} name={j.name} size={28} />{j.name}</span></td>
                    {rounds.map((r) => {
                      const p = judgeProgress(idx, j.id, r, cands)
                      return (
                        <td key={r}>
                          <div className="cell-stack">
                            <ProgressBar have={p.have} need={p.need} />
                            {submitted(j.id, r) && <Pill tone="good">Submitted</Pill>}
                          </div>
                        </td>
                      )
                    })}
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
