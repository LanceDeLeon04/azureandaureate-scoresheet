import { useCallback, useEffect, useMemo, useState } from 'react'
import { adminSnapshot, ApiError } from '../lib/api'
import { buildIndex } from '../lib/scoring'
import { photoSig, usePhotos } from '../lib/usePhotos'
import type { AdminSnapshot, Session } from '../lib/types'
import type { AdminCtx } from './adminTypes'
import { Hero, Tabs, TopBar } from './ui'
import Dashboard from './admin/Dashboard'
import JudgesTab from './admin/JudgesTab'
import CandidatesTab from './admin/CandidatesTab'
import Round1Tab from './admin/Round1Tab'
import Round2Tab from './admin/Round2Tab'
import AwardsTab from './admin/AwardsTab'
import FacultyTab from './admin/FacultyTab'
import SheetsTab from './admin/SheetsTab'
import SettingsTab from './admin/SettingsTab'

type TabId = 'dashboard' | 'judges' | 'candidates' | 'round1' | 'round2' | 'awards' | 'faculty' | 'sheets' | 'settings'

export default function AdminApp({ session, onSignOut }: { session: Session; onSignOut: (remote?: boolean) => void }) {
  const [snap, setSnap] = useState<AdminSnapshot | null>(null)
  const [tab, setTab] = useState<TabId>('dashboard')
  const [error, setError] = useState('')
  const [live, setLive] = useState(true)

  const reload = useCallback(async () => {
    try {
      setSnap(await adminSnapshot(session.token))
      setLive(true)
    } catch (e) {
      if (e instanceof ApiError && e.auth) return onSignOut(false)
      setLive(false)
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [session.token, onSignOut])

  useEffect(() => {
    void reload()
    const t = setInterval(() => void reload(), 8000)
    return () => clearInterval(t)
  }, [reload])

  const run = useCallback(
    async (fn: () => Promise<unknown>) => {
      try {
        setError('')
        await fn()
        await reload()
        return true
      } catch (e) {
        if (e instanceof ApiError && e.auth) onSignOut(false)
        else setError(e instanceof Error ? e.message : String(e))
        return false
      }
    },
    [reload, onSignOut],
  )

  const photos = usePhotos(session.token, snap ? photoSig([...snap.candidates, ...snap.judges]) : '')
  const idx = useMemo(() => buildIndex(snap?.scores ?? []), [snap])

  if (!snap) {
    return (
      <div className="center-screen">
        {error ? <div className="alert error">{error}</div> : <div className="spinner" aria-label="Loading" />}
        {error && <button className="btn" onClick={() => onSignOut(false)}>Back to sign-in</button>}
      </div>
    )
  }

  const ctx: AdminCtx = {
    token: session.token,
    snap,
    idx,
    judges: snap.judges.filter((j) => j.is_active),
    cands: snap.candidates,
    photos,
    reload,
    run,
  }

  const tabs: { id: TabId; label: string; badge?: string | number }[] = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'judges', label: 'Judges & Keys', badge: snap.judges.length },
    { id: 'candidates', label: 'Candidates', badge: snap.candidates.length },
    { id: 'round1', label: 'Round 1' },
    { id: 'round2', label: 'Round 2', badge: snap.candidates.filter((c) => c.is_finalist).length || undefined },
    { id: 'awards', label: 'Special Awards' },
    { id: 'faculty', label: 'Faculty Choice', badge: snap.faculty_links?.length || undefined },
    { id: 'sheets', label: 'Judge Sheets' },
    { id: 'settings', label: 'Settings' },
  ]

  return (
    <div className="app">
      <TopBar
        title="Admin console"
        subtitle="Mr. & Ms. SCS 2026 · AZURE & AUREATE"
        right={
          <>
            <span className={`live ${live ? 'on' : ''}`} title="Auto-refreshes every 8 seconds">
              <i /> {live ? 'Live' : 'Offline'}
            </span>
            <button className="btn ghost" onClick={() => onSignOut()}>
              Sign out
            </button>
          </>
        }
      />
      <main className="container wide">
        <Hero kicker="Tabulation Console" />
        {error && (
          <div className="alert error">
            {error} <button className="link" onClick={() => setError('')}>dismiss</button>
          </div>
        )}
        {snap.settings.passcode_is_default === 'true' && (
          <div className="alert warn no-print">
            You are still using the default admin passcode. <button className="link" onClick={() => setTab('settings')}>Change it in Settings</button> before sharing judge keys.
          </div>
        )}
        <Tabs tabs={tabs} value={tab} onChange={setTab} className="no-print" />
        {tab === 'dashboard' && <Dashboard ctx={ctx} goto={(t) => setTab(t as TabId)} />}
        {tab === 'judges' && <JudgesTab ctx={ctx} />}
        {tab === 'candidates' && <CandidatesTab ctx={ctx} />}
        {tab === 'round1' && <Round1Tab ctx={ctx} />}
        {tab === 'round2' && <Round2Tab ctx={ctx} />}
        {tab === 'awards' && <AwardsTab ctx={ctx} />}
        {tab === 'faculty' && <FacultyTab ctx={ctx} />}
        {tab === 'sheets' && <SheetsTab ctx={ctx} />}
        {tab === 'settings' && <SettingsTab ctx={ctx} />}
      </main>
    </div>
  )
}
