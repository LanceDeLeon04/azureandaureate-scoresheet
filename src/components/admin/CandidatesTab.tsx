import { candNo } from '../../lib/config'
import { useEffect, useState } from 'react'
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { adminReorderCandidates, adminSetSegmentOrder, adminDeleteCandidate, adminSaveCandidate, adminSetPhoto } from '../../lib/api'
import { ADVANCE_PER_CATEGORY, GENDER_LABEL, SEGMENTS, SEGMENT_ORDER, type Gender, type SegmentId } from '../../lib/config'
import { applyOrder } from '../../lib/order'
import type { Candidate } from '../../lib/types'
import type { AdminCtx } from '../adminTypes'
import { Avatar, PhotoField } from '../Photo'
import { Empty, Pill } from '../ui'
import { useDialog } from '../Dialog'

interface Form {
  id?: string
  number: string
  name: string
  gender: Gender
  program: string
  year_level: string
  /** undefined = leave unchanged, null = remove, string = new cropped photo (data URL) */
  photo?: string | null
}

const blank = (n: number): Form => ({ number: String(n), name: '', gender: 'Mr', program: '', year_level: '' })

interface RowProps { c: Candidate; photo?: string | null; onEdit: () => void; onDelete: () => void; pos: number }

function Cells({ c, photo, onEdit, onDelete }: Omit<RowProps, 'pos'>) {
  return (
    <>
      <td>{candNo(c)}</td>
      <td><Avatar src={photo} name={c.name} shape="portrait" size={36} /></td>
      <td>{c.name}</td>
      <td>{c.gender === 'Mr' ? 'Mr. SCS' : 'Ms. SCS'}</td>
      <td>{c.program ?? '—'}</td>
      <td>{c.year_level ?? '—'}</td>
      <td>{c.is_finalist ? <Pill tone="gold">Finalist</Pill> : <Pill>Round 1</Pill>}</td>
      <td className="actions">
        <button className="btn sm" onClick={onEdit}>
          Edit
        </button>
        <button className="btn sm danger" onClick={onDelete}>
          Delete
        </button>
      </td>
    </>
  )
}

function Row({ pos, ...rest }: RowProps) {
  const c = rest.c
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: c.id })
  return (
    <tr ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, position: 'relative', zIndex: isDragging ? 5 : undefined, background: isDragging ? 'var(--gold-100)' : undefined, boxShadow: isDragging ? '0 8px 20px rgba(0,19,61,.25)' : undefined }}>
      <td className="drag-cell">
        <button type="button" ref={setActivatorNodeRef} className="drag-handle" aria-label={`Drag to reorder ${c.name}`} title="Drag to reorder" {...attributes} {...listeners}>
          ⋮⋮
        </button>
        <span className="seq">{pos}</span>
      </td>
      <Cells {...rest} />
    </tr>
  )
}

/** Shown while a part cannot be sequenced yet (Round 2 before the Top 3 are determined): no handle, no number. */
function StaticRow(rest: Omit<RowProps, 'pos'>) {
  return (
    <tr>
      <td className="drag-cell"><span className="seq" title="No sequence yet">—</span></td>
      <Cells {...rest} />
    </tr>
  )
}

const HEAD = (
  <thead>
    <tr>
      <th>Seq.</th>
      <th>No.</th>
      <th>Photo</th>
      <th>Name</th>
      <th>Category</th>
      <th>Program</th>
      <th>Year</th>
      <th>Status</th>
      <th />
    </tr>
  </thead>
)

export default function CandidatesTab({ ctx }: { ctx: AdminCtx }) {
  const { cands, token, run, photos, snap } = ctx
  const orders = snap.orders ?? {}
  const dialog = useDialog()
  const nextNoFor = (g: Gender) => (cands.filter((c) => c.gender === g).reduce((m, c) => Math.max(m, c.number), 0) || 0) + 1
  const [form, setForm] = useState<Form>(blank(nextNoFor('Mr')))
  const editing = Boolean(form.id)
  const [view, setView] = useState<'default' | SegmentId>('default')
  // Round 2 parts (Q&A, Posture) only involve the Top 3 per category, so they have no sequence until those are determined.
  const isR2 = (v: 'default' | SegmentId) => v !== 'default' && SEGMENTS[v].round === 'round2'
  const top3Set = cands.some((c) => c.is_finalist)
  const locked = (v: 'default' | SegmentId) => isR2(v) && !top3Set
  const viewList = (() => {
    if (view === 'default') return cands
    const ordered = applyOrder(cands, orders[view])
    return isR2(view) ? ordered.filter((c) => c.is_finalist) : ordered
  })()
  const [list, setList] = useState(viewList)
  const sig = viewList.map((c) => c.id).join(',')
  useEffect(() => setList(viewList), [sig, cands, view]) // eslint-disable-line react-hooks/exhaustive-deps
  const custom = (v: 'default' | SegmentId) => v !== 'default' && !locked(v) && (orders[v]?.length ?? 0) > 0
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const groups: Gender[] = ['Mr', 'Ms']

  // The sequence is kept per category: Mr. and Ms. each have their own running order, saved as Mr. ids then Ms. ids.
  async function persist(next: Candidate[]) {
    const full = groups.flatMap((g) => next.filter((c) => c.gender === g))
    setList(full)
    const ids = full.map((c) => c.id)
    await run(() => (view === 'default' ? adminReorderCandidates(token, ids) : adminSetSegmentOrder(token, view, ids)))
  }
  function onDragEnd(g: Gender) {
    return (e: DragEndEvent) => {
      const { active, over } = e
      if (!over || active.id === over.id) return
      const sub = list.filter((c) => c.gender === g)
      const from = sub.findIndex((c) => c.id === active.id)
      const to = sub.findIndex((c) => c.id === over.id)
      if (from < 0 || to < 0) return
      const moved = arrayMove(sub, from, to)
      void persist(groups.flatMap((x) => (x === g ? moved : list.filter((c) => c.gender === x))))
    }
  }
  const byNumber = () => [...list].sort((a, b) => a.gender.localeCompare(b.gender) || a.number - b.number)
  const useDefault = () => run(() => adminSetSegmentOrder(token, view, []))

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const number = parseInt(form.number, 10)
    if (!form.name.trim() || Number.isNaN(number)) return
    const ok = await run(async () => {
      const id = await adminSaveCandidate(token, { id: form.id, number, name: form.name, gender: form.gender, program: form.program, year_level: form.year_level })
      if (form.photo !== undefined) await adminSetPhoto(token, 'candidate', id, form.photo)
    })
    if (ok) setForm({ ...blank(number + 1), gender: form.gender })
  }

  const confirmDelete = async (c: Candidate) => {
    if (await dialog({ title: `Delete ${c.name}?`, message: 'This also deletes every score for this candidate. It cannot be undone.', confirmLabel: 'Delete', danger: true })) void run(() => adminDeleteCandidate(token, c.id))
  }

  function edit(c: Candidate) {
    setForm({ id: c.id, number: String(c.number), name: c.name, gender: c.gender, program: c.program ?? '', year_level: c.year_level ?? '' })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="stack">
      <section className="card">
        <h3>{editing ? 'Edit candidate' : 'Add candidate'}</h3>
        <form className="grid-form" onSubmit={save}>
          <div className="field">
            <span>Photo</span>
            <PhotoField
              shape="portrait"
              size={64}
              name={form.name}
              value={form.photo === undefined ? (form.id ? photos.candidates[form.id] : null) : form.photo}
              onChange={(d) => setForm({ ...form, photo: d })}
            />
          </div>
          <label className="field">
            <span>No.</span>
            <input type="number" min={1} value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} />
          </label>
          <label className="field grow">
            <span>Full name</span>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Candidate name" />
          </label>
          <label className="field">
            <span>Category</span>
            <select value={form.gender} onChange={(e) => {
              const g = e.target.value as Gender
              setForm({ ...form, gender: g, number: form.id ? form.number : String(nextNoFor(g)) })
            }}>
              <option value="Mr">Mr. SCS</option>
              <option value="Ms">Ms. SCS</option>
            </select>
          </label>
          <label className="field">
            <span>Program</span>
            <select value={form.program} onChange={(e) => setForm({ ...form, program: e.target.value })}>
              <option value="">—</option>
              <option value="BSIT">BSIT</option>
              <option value="BSIS">BSIS</option>
              <option value="BSCS">BSCS</option>
              <option value="Other">Other</option>
            </select>
          </label>
          <label className="field">
            <span>Year</span>
            <select value={form.year_level} onChange={(e) => setForm({ ...form, year_level: e.target.value })}>
              <option value="">—</option>
              {['1st year', '2nd year', '3rd year', '4th year'].map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </label>
          <div className="form-actions">
            <button className="btn primary" disabled={!form.name.trim()}>
              {editing ? 'Save changes' : 'Add candidate'}
            </button>
            {editing && (
              <button type="button" className="btn" onClick={() => setForm(blank(nextNoFor('Mr')))}>
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="card">
        <div className="card-head">
          <h3>Candidates ({cands.length})</h3>
          {cands.length > 1 &&
            (locked(view) ? null : view === 'default' ? (
              <button className="btn sm" onClick={() => void persist(byNumber())} title="Mister first, then Miss, each by number">
                Reset to number order
              </button>
            ) : (
              <button className="btn sm" disabled={!custom(view)} onClick={() => void useDefault()} title="Remove this part's custom order and follow the default sequence">
                Use default order
              </button>
            ))}
        </div>
        {cands.length > 1 && (
          <>
            <div className="seq-tabs" role="tablist" aria-label="Sequence for">
              <span className="muted tiny">Sequence for</span>
              <button role="tab" aria-selected={view === 'default'} className={`seq-tab ${view === 'default' ? 'on' : ''}`} onClick={() => setView('default')}>
                Default
              </button>
              {SEGMENT_ORDER.map((id) => (
                <button key={id} role="tab" aria-selected={view === id} className={`seq-tab ${view === id ? 'on' : ''}`} onClick={() => setView(id)}>
                  {SEGMENTS[id].short}
                  {locked(id) && <i className="lock" title="Available once the Top 3 are determined" aria-label="locked until Top 3 are determined" />}
                  {custom(id) && <i title="Custom order" aria-label="custom order" />}
                </button>
              ))}
            </div>
            <p className="muted tiny">
              {view === 'default'
                ? 'The default sequence is used by every part that has no custom order. Mr. and Ms. are sequenced separately. Drag the ⋮⋮ handle to reorder. It does not change candidate numbers.'
                : locked(view)
                  ? `${SEGMENTS[view].label} has no sequence yet. It is set only for the Top ${ADVANCE_PER_CATEGORY} Mr. and Top ${ADVANCE_PER_CATEGORY} Ms. — advance the finalists in Round 1 first.`
                  : custom(view)
                    ? `${SEGMENTS[view].label} has its own order for each category. Judges see candidates in this sequence for this part only.${isR2(view) ? ' Only the Top 3 per category are listed here.' : ''}`
                    : `${SEGMENTS[view].label} follows the default order. Drag any row to give this part its own sequence.${isR2(view) ? ' Only the Top 3 per category are listed here.' : ''}`}
            </p>
          </>
        )}
        {cands.length === 0 ? (
          <Empty>No candidates yet. The rulebook specifies 10 candidates (individually scored, ranked separately as Mr. and Ms.).</Empty>
        ) : locked(view) ? (
          <div className="table-wrap">
            <div className="alert warn">The Top {ADVANCE_PER_CATEGORY} have not been determined, so {SEGMENTS[view as SegmentId].label} has no sequence yet. Candidates are shown below without a sequence.</div>
            <table>
              {HEAD}
              <tbody>
                {cands.map((c) => (
                  <StaticRow key={c.id} c={c} photo={photos.candidates[c.id]} onEdit={() => edit(c)} onDelete={() => void confirmDelete(c)} />
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          groups.map((g) => {
            const sub = list.filter((c) => c.gender === g)
            if (!sub.length) return null
            return (
              <div key={g} className="table-wrap">
                <h4 className="seq-group">{GENDER_LABEL[g]} ({sub.length})</h4>
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd(g)}>
                  <table>
                    {HEAD}
                    <SortableContext items={sub.map((c) => c.id)} strategy={verticalListSortingStrategy}>
                      <tbody>
                        {sub.map((c, i) => (
                          <Row key={c.id} c={c} pos={i + 1} photo={photos.candidates[c.id]} onEdit={() => edit(c)} onDelete={() => void confirmDelete(c)} />
                        ))}
                      </tbody>
                    </SortableContext>
                  </table>
                </DndContext>
              </div>
            )
          })
        )}
      </section>
    </div>
  )
}
