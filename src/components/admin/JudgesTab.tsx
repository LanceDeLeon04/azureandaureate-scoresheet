import { useState } from 'react'
import { adminCreateJudge, adminDeleteJudge, adminRegenKey, adminReopen, adminSetPhoto, adminUpdateJudge } from '../../lib/api'
import { ROUNDS, type RoundId } from '../../lib/config'
import type { AdminCtx } from '../adminTypes'
import { PhotoField } from '../Photo'
import { Empty, Pill } from '../ui'
import { useDialog } from '../Dialog'
import { IconBtn, IconCheck, IconCopy, IconEye, IconEyeOff } from '../Icons'

export default function JudgesTab({ ctx }: { ctx: AdminCtx }) {
  const { snap, token, run, photos } = ctx
  const dialog = useDialog()
  const [name, setName] = useState('')
  const [reveal, setReveal] = useState<Record<string, boolean>>({})
  const [copied, setCopied] = useState('')

  async function create(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    const ok = await run(async () => {
      const r = await adminCreateJudge(token, name)
      setReveal((p) => ({ ...p, [r.id]: true }))
    })
    if (ok) setName('')
  }

  async function copy(key: string) {
    try {
      await navigator.clipboard.writeText(key)
      setCopied(key)
      setTimeout(() => setCopied(''), 1500)
    } catch {
      void dialog({ title: 'Copy the access key', message: 'Select and copy the key below.', value: key, confirmLabel: 'Done', hideCancel: true })
    }
  }

  const submitted = (j: string, r: RoundId) => snap.submissions.some((s) => s.judge_id === j && s.round === r)

  return (
    <div className="stack">
      <section className="card no-print">
        <h3>Generate a judge key</h3>
        <form className="inline-form" onSubmit={create}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Judge name (e.g. Prof. Dela Cruz)" />
          <button className="btn primary" disabled={!name.trim()}>
            Generate key
          </button>
        </form>
        <p className="muted tiny">Each judge signs in with their own access key. Keys can be deactivated or regenerated at any time.</p>
      </section>

      <section className="card no-print">
        <div className="card-head">
          <h3>Judges ({snap.judges.length})</h3>
          {snap.judges.length > 0 && (
            <button className="btn" onClick={() => window.print()}>
              Print key slips
            </button>
          )}
        </div>
        {snap.judges.length === 0 ? (
          <Empty>No judges yet. Add your first judge above.</Empty>
        ) : (
          <div className="table-wrap no-print">
            <table>
              <thead>
                <tr>
                  <th>Photo</th>
                  <th>Judge</th>
                  <th>Access key</th>
                  <th>Status</th>
                  <th>Submitted</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {snap.judges.map((j) => (
                  <tr key={j.id} className={j.is_active ? '' : 'dim'}>
                    <td>
                      <PhotoField
                        shape="round"
                        size={44}
                        name={j.name}
                        value={photos.judges[j.id]}
                        onChange={(d) => void run(() => adminSetPhoto(token, 'judge', j.id, d))}
                      />
                    </td>
                    <td>
                      <input
                        className="plain"
                        defaultValue={j.name}
                        onBlur={(e) => {
                          const v = e.target.value.trim()
                          if (v && v !== j.name) void run(() => adminUpdateJudge(token, j.id, v, j.is_active))
                        }}
                      />
                    </td>
                    <td>
                      <code className="key">{reveal[j.id] ? j.access_key : 'SCS-••••-••••'}</code>{' '}
                      <span className="key-actions">
                        <IconBtn label={reveal[j.id] ? 'Hide key' : 'Show key'} onClick={() => setReveal((p) => ({ ...p, [j.id]: !p[j.id] }))}>
                          {reveal[j.id] ? <IconEyeOff /> : <IconEye />}
                        </IconBtn>
                        <IconBtn label={copied === j.access_key ? 'Copied' : 'Copy key'} tone={copied === j.access_key ? 'good' : undefined} onClick={() => void copy(j.access_key)}>
                          {copied === j.access_key ? <IconCheck /> : <IconCopy />}
                        </IconBtn>
                      </span>
                    </td>
                    <td>{j.is_active ? <Pill tone="good">Active</Pill> : <Pill>Inactive</Pill>}</td>
                    <td>
                      <div className="chips">
                        {(Object.keys(ROUNDS) as RoundId[]).map((r) =>
                          submitted(j.id, r) ? (
                            <button key={r} className="chip on" title="Click to reopen this sheet for editing" onClick={async () => (await dialog({ title: `Reopen ${ROUNDS[r].label}?`, message: `${j.name} will be able to edit this sheet again.`, confirmLabel: 'Reopen' })) && void run(() => adminReopen(token, j.id, r))}>
                              {ROUNDS[r].label.split(' · ')[0]} ✓ · reopen
                            </button>
                          ) : (
                            <span key={r} className="chip">
                              {ROUNDS[r].label.split(' · ')[0]}
                            </span>
                          ),
                        )}
                      </div>
                    </td>
                    <td className="actions">
                      <button className="btn sm" onClick={() => void run(() => adminUpdateJudge(token, j.id, j.name, !j.is_active))}>
                        {j.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        className="btn sm"
                        onClick={async () => {
                          if (await dialog({ title: `New key for ${j.name}?`, message: 'The old key stops working immediately.', confirmLabel: 'Generate new key' }))
                            void run(async () => {
                              await adminRegenKey(token, j.id)
                              setReveal((p) => ({ ...p, [j.id]: true }))
                            })
                        }}
                      >
                        New key
                      </button>
                      <button
                        className="btn sm danger"
                        onClick={async () => (await dialog({ title: `Delete ${j.name}?`, message: 'All of this judge’s scores are deleted too. This cannot be undone.', confirmLabel: 'Delete', danger: true })) && void run(() => adminDeleteJudge(token, j.id))}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Printable slips */}
      <section className="print-only slips">
        <h2>Mr. &amp; Ms. SCS 2026 — Judge Access Keys</h2>
        {snap.judges
          .filter((j) => j.is_active)
          .map((j) => (
            <div className="slip" key={j.id}>
              <div className="slip-name">{j.name}</div>
              <div className="slip-key">{j.access_key}</div>
              <div className="slip-note">Confidential — do not share. Sign in using the “Judge” tab.</div>
            </div>
          ))}
      </section>
    </div>
  )
}
