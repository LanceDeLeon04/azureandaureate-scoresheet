import { useState } from 'react'
import { loginAdmin, loginJudge } from '../lib/api'
import type { Session } from '../lib/types'

export default function Login({ onSignIn }: { onSignIn: (s: Session) => void }) {
  const [mode, setMode] = useState<'judge' | 'admin'>('judge')
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!value.trim()) return
    setBusy(true)
    setError('')
    try {
      if (mode === 'admin') {
        const r = await loginAdmin(value)
        onSignIn({ token: r.token, role: 'admin' })
      } else {
        const r = await loginJudge(value)
        onSignIn({ token: r.token, role: 'judge', judgeName: r.judge.name })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-wrap">
      <div className="login-glow g1" aria-hidden />
      <div className="login-glow g2" aria-hidden />
      <div className="login-card">
        <div className="login-seal">
          <img src="/SCSLogo.png" alt="SCS School of Computer Studies seal" />
        </div>
        <p className="eyebrow">
          <span>SCS Student Council · General Assembly 2026</span>
        </p>
        <h1 className="brand-title">
          Mr. &amp; Ms. SCS 2026
          <span>
            <i>AZURE</i> <u>◆</u> <b>AUREATE</b>
          </span>
        </h1>
        <p className="login-sub">Judges’ Tabulation &amp; Scoring System</p>

        <div className="segmented" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'judge'} className={mode === 'judge' ? 'on' : ''} onClick={() => { setMode('judge'); setValue(''); setError('') }}>
            Judge
          </button>
          <button type="button" role="tab" aria-selected={mode === 'admin'} className={mode === 'admin' ? 'on' : ''} onClick={() => { setMode('admin'); setValue(''); setError('') }}>
            Admin
          </button>
        </div>

        <form onSubmit={submit}>
          <label className="field">
            <span>{mode === 'judge' ? 'Judge access key' : 'Admin passcode'}</span>
            <input
              autoFocus
              type={mode === 'admin' ? 'password' : 'text'}
              value={value}
              onChange={(e) => setValue(mode === 'judge' ? e.target.value.toUpperCase() : e.target.value)}
              placeholder={mode === 'judge' ? 'SCS-XXXX-XXXX' : '••••••••'}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className={mode === 'judge' ? 'mono' : ''}
            />
          </label>
          {error && <div className="alert error">{error}</div>}
          <button className="btn primary block" disabled={busy || !value.trim()}>
            {busy ? 'Checking…' : mode === 'judge' ? 'Enter scoring room' : 'Open admin console'}
          </button>
        </form>
        <p className="tiny login-foot">
          {mode === 'judge' ? 'Your access key is issued by the SCS Student Council.' : 'Admins can see all scores and issue judge keys.'}
        </p>
      </div>
    </div>
  )
}
