import { useState } from 'react'
import { adminCreateFacultyLink, adminDeleteFacultyLink } from '../../lib/api'
import type { AdminCtx } from '../adminTypes'
import { useDialog } from '../Dialog'
import { IconBtn, IconCheck, IconCopy } from '../Icons'
import { Empty, Pill } from '../ui'

export const facultyUrl = (token: string) => `${window.location.origin}/?faculty=${token}`

export default function FacultyTab({ ctx }: { ctx: AdminCtx }) {
  const { snap, token, run, cands } = ctx
  const dialog = useDialog()
  const [name, setName] = useState('')
  const [copied, setCopied] = useState('')
  const links = snap.faculty_links ?? []
  const byId = new Map(cands.map((c) => [c.id, c]))
  const voted = links.filter((l) => l.used_at).length

  async function create(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    let created = ''
    const ok = await run(async () => {
      created = (await adminCreateFacultyLink(token, name)).link_token
    })
    if (ok) {
      setName('')
      if (created) void copy(created)
    }
  }

  async function copy(t: string) {
    const url = facultyUrl(t)
    try {
      await navigator.clipboard.writeText(url)
      setCopied(t)
      setTimeout(() => setCopied(''), 1800)
    } catch {
      void dialog({ title: 'Copy the voting link', message: 'Select and copy the link below.', value: url, confirmLabel: 'Done', hideCancel: true })
    }
  }

  const label = (id: string | null) => {
    const c = id ? byId.get(id) : undefined
    return c ? `#${c.number} ${c.name}` : '—'
  }

  const tally = cands
    .map((c) => ({ c, n: c.faculty_choice_votes ?? 0 }))
    .sort((a, b) => b.n - a.n || a.c.number - b.c.number)

  return (
    <div className="stack">
      <section className="card no-print">
        <h3>Generate a faculty voting link</h3>
        <form className="inline-form" onSubmit={create}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Faculty name (e.g. Prof. Dela Cruz)" />
          <button className="btn primary" disabled={!name.trim()}>
            Generate link
          </button>
        </form>
        <p className="muted tiny">
          Each link is unique to one faculty member and works once: they pick 1 Mister and 1 Miss for the Faculty Choice Award, then the link is locked.
          Tallies feed the Special Awards tab automatically.
        </p>
      </section>

      <section className="card no-print">
        <div className="card-head">
          <h3>
            Faculty links ({links.length}) <span className="muted tiny">· {voted} voted</span>
          </h3>
        </div>
        {links.length === 0 ? (
          <Empty>No links yet. Enter a faculty name above to generate one.</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Faculty</th>
                  <th>Status</th>
                  <th>Mister vote</th>
                  <th>Miss vote</th>
                  <th>Link</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {links.map((l) => (
                  <tr key={l.id}>
                    <td className="strong">{l.faculty_name}</td>
                    <td>{l.used_at ? <Pill tone="good">Voted</Pill> : <Pill tone="warn">Pending</Pill>}</td>
                    <td>{label(l.mister_id)}</td>
                    <td>{label(l.miss_id)}</td>
                    <td>
                      {l.used_at ? (
                        <span className="muted tiny">Used</span>
                      ) : (
                        <span className="key-actions">
                          <IconBtn label={copied === l.link_token ? 'Copied' : 'Copy link'} tone={copied === l.link_token ? 'good' : undefined} onClick={() => void copy(l.link_token)}>
                            {copied === l.link_token ? <IconCheck /> : <IconCopy />}
                          </IconBtn>
                          <code className="key tiny">…{l.link_token.slice(-6)}</code>
                        </span>
                      )}
                    </td>
                    <td className="actions">
                      <button
                        className="btn sm danger"
                        onClick={async () =>
                          (await dialog({
                            title: `Delete ${l.faculty_name}'s link?`,
                            message: l.used_at ? 'Their vote is removed from the tally too. This cannot be undone.' : 'The link stops working immediately.',
                            confirmLabel: 'Delete',
                            danger: true,
                          })) && void run(() => adminDeleteFacultyLink(token, l.id))
                        }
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

      <section className="card no-print">
        <h3>Live tally</h3>
        {cands.length === 0 ? (
          <Empty>Add candidates first.</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>No.</th>
                  <th>Candidate</th>
                  <th>Cat.</th>
                  <th>Faculty votes</th>
                </tr>
              </thead>
              <tbody>
                {tally.map(({ c, n }) => (
                  <tr key={c.id}>
                    <td>{c.number}</td>
                    <td>{c.name}</td>
                    <td>{c.gender === 'Mr' ? 'Mr.' : 'Ms.'}</td>
                    <td className="strong">{n}</td>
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
