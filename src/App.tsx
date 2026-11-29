import { useCallback, useState } from 'react'
import { isConfigured } from './lib/supabase'
import { logout } from './lib/api'
import type { Session } from './lib/types'
import Login from './components/Login'
import JudgeApp from './components/JudgeApp'
import AdminApp from './components/AdminApp'
import FacultyVote from './components/FacultyVote'

const STORAGE_KEY = 'scs_pageant_session'

function loadSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

export default function App() {
  const facultyLink = new URLSearchParams(window.location.search).get('faculty')
  const [session, setSession] = useState<Session | null>(loadSession)

  const signIn = useCallback((s: Session) => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(s))
    } catch {
      /* private mode — session lives in memory only */
    }
    setSession(s)
  }, [])

  const signOut = useCallback(
    (remote = true) => {
      if (remote && session) void logout(session.token)
      try {
        sessionStorage.removeItem(STORAGE_KEY)
      } catch {
        /* ignore */
      }
      setSession(null)
    },
    [session],
  )

  if (!isConfigured) {
    return (
      <div className="login-wrap">
        <div className="login-card">
          <h1 className="brand-title">Setup needed</h1>
          <p className="muted">
            Add the same Supabase credentials you use in your Princess Mood Checker app to a <code>.env</code> file (or your
            hosting provider’s environment variables), then restart:
          </p>
          <pre className="code">{`VITE_SUPABASE_URL=...\nVITE_SUPABASE_ANON_KEY=...`}</pre>
        </div>
      </div>
    )
  }

  if (facultyLink) return <FacultyVote link={facultyLink.trim()} />
  if (!session) return <Login onSignIn={signIn} />
  if (session.role === 'admin') return <AdminApp session={session} onSignOut={signOut} />
  return <JudgeApp session={session} onSignOut={signOut} />
}
