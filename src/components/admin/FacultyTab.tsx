import { candNo } from '../../lib/config'
import { useState } from 'react'
import { adminCreateFacultyLink, adminResetFacultyLink } from '../../lib/api'
import { downloadFacultyLinksPdf } from '../../lib/facultyPdf'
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
  const [bulk, setBulk] = useState('')
  const [pdfBusy, setPdfBusy] = useState(false)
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

  async function createBulk(e: React.FormEvent) {
    e.preventDefault()
    const names = [...new Set(bulk.split('\n').map((n) => n.trim()).filter(Boolean))]
    if (!names.length) return
    const ok = await run(async () => {
      for (const n of names) await adminCreateFacultyLink(token, n)
    })
    if (ok) setBulk('')
  }

  const pending = links.filter((l) => !l.used_at)

  async function pdf() {
    setPdfBusy(true)
    try {
      await downloadFacultyLinksPdf(pending, facultyUrl)
    } catch (e) {
      void dialog({ title: 'Could not create the PDF', message: e instanceof Error ? e.message : String(e), confirmLabel: 'OK', hideCancel: true })
    } finally {
      setPdfBusy(false)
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
    return c ? `${candNo(c)} ${c.name}` : '—'
  }

  const tally = cands
    .map((c) => ({ c, n: c.faculty_choice_votes ?? 0 }))
    .sort((a, b) => b.n - a.n || a.c.gender.localeCompare(b.c.gender) || a.c.number - b.c.number)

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
        <details className="bulk">
          <summary>Add many faculty at once</summary>
          <form onSubmit={createBulk} className="stack">
            <textarea rows={5} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={'One faculty name per line\nProf. Dela Cruz\nDr. Santos'} />
            <div>
              <button className="btn primary" disabled={!bulk.trim()}>
                Generate all links
              </button>
            </div>
          </form>
        </details>
      </section>

      <section className="card no-print">
        <div className="card-head">
          <h3>
            Faculty links ({links.length}) <span className="muted tiny">· {voted} voted</span>
          </h3>
          {pending.length > 0 && (
            <button className="btn" disabled={pdfBusy} onClick={() => void pdf()}>
              {pdfBusy ? 'Preparing PDF…' : `Download all links (PDF · ${pending.length})`}
            </button>
          )}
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
                      {
                        <span className="key-actions">
                          <IconBtn label={copied === l.link_token ? 'Copied' : 'Copy link'} tone={copied === l.link_token ? 'good' : undefined} onClick={() => void copy(l.link_token)}>
                            {copied === l.link_token ? <IconCheck /> : <IconCopy />}
                          </IconBtn>
                          <code className="key tiny">…{l.link_token.slice(-6)}</code>
                        </span>
                      }
                    </td>
                    <td className="actions">
                      <button
                        className="btn sm"
                        disabled={!l.used_at}
                        title={l.used_at ? 'Clear this vote and make the same link usable again' : 'Nothing to reset — link not used yet'}
                        onClick={async () =>
                          (await dialog({
                            title: `Reset ${l.faculty_name}'s link?`,
                            message: 'Their vote is removed from the tally and the same link becomes usable again. The link itself is not deleted.',
                            confirmLabel: 'Reset',
                          })) && void run(() => adminResetFacultyLink(token, l.id))
                        }
                      >
                        Reset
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
                    <td>{candNo(c)}</td>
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
