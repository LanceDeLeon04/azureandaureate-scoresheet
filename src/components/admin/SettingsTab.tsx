import { useState } from 'react'
import { adminChangePasscode, adminClearScores, adminSetFinalists, adminSetSetting } from '../../lib/api'
import { ROUNDS, type RoundId } from '../../lib/config'
import type { AdminCtx } from '../adminTypes'
import { Pill } from '../ui'
import { useDialog } from '../Dialog'

export default function SettingsTab({ ctx }: { ctx: AdminCtx }) {
  const dialog = useDialog()
  const { snap, token, run } = ctx
  const [pass, setPass] = useState('')
  const [pass2, setPass2] = useState('')
  const [msg, setMsg] = useState('')

  async function changePass(e: React.FormEvent) {
    e.preventDefault()
    setMsg('')
    if (pass.length < 8) return setMsg('Use at least 8 characters.')
    if (pass !== pass2) return setMsg('Passcodes do not match.')
    const ok = await run(() => adminChangePasscode(token, pass))
    if (ok) {
      setMsg('Passcode updated.')
      setPass('')
      setPass2('')
    }
  }

  return (
    <div className="stack">
      <section className="card">
        <h3>Round access</h3>
        <p className="muted">Close a round to freeze judges’ sheets. Opening a round lets judges enter or edit scores until they submit.</p>
        <div className="toggle-row">
          {(Object.keys(ROUNDS) as RoundId[]).map((r) => {
            const on = snap.settings[ROUNDS[r].settingKey] === 'true'
            return (
              <label key={r} className="toggle">
                <input type="checkbox" checked={on} onChange={(e) => void run(() => adminSetSetting(token, ROUNDS[r].settingKey, String(e.target.checked)))} />
                <span className="track" />
                <span className="toggle-label">
                  {ROUNDS[r].label} <Pill tone={on ? 'good' : 'neutral'}>{on ? 'Open' : 'Closed'}</Pill>
                </span>
              </label>
            )
          })}
        </div>
      </section>

      <section className="card">
        <h3>Change admin passcode</h3>
        <form className="grid-form" onSubmit={changePass}>
          <label className="field grow">
            <span>New passcode</span>
            <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="new-password" />
          </label>
          <label className="field grow">
            <span>Confirm</span>
            <input type="password" value={pass2} onChange={(e) => setPass2(e.target.value)} autoComplete="new-password" />
          </label>
          <div className="form-actions">
            <button className="btn primary" disabled={!pass}>Update passcode</button>
          </div>
        </form>
        {msg && <p className="tiny">{msg}</p>}
      </section>

      <section className="card danger-zone">
        <h3>Danger zone</h3>
        <p className="muted">Use these before the event to wipe test data. Both actions are permanent.</p>
        <div className="head-actions">
          <button
            className="btn"
            onClick={async () => (await dialog({ title: 'Reset finalists?', message: 'Round 2 will be empty until you advance finalists again.', confirmLabel: 'Reset finalists', danger: true })) && void run(() => adminSetFinalists(token, []))}
          >
            Reset finalists
          </button>
          <button
            className="btn danger"
            onClick={async () => {
              const ok = await dialog({
                title: 'Delete all scores?',
                message: 'This permanently deletes ALL scores, submissions and finalists.',
                requireText: 'RESET',
                confirmLabel: 'Delete everything',
                danger: true,
              })
              if (ok) void run(() => adminClearScores(token))
            }}
          >
            Delete all scores
          </button>
        </div>
      </section>
    </div>
  )
}
