import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { judgeSnapshot, saveScores, submitRound, ApiError, type SaveRow } from '../lib/api'
import { candNo, GENDER_LABEL, ROUNDS, SEGMENTS, SEGMENT_ORDER, criteriaCount, type Gender, type RoundId, type SegmentId } from '../lib/config'
import type { Candidate, JudgeSnapshot, Session } from '../lib/types'
import { fmt } from '../lib/scoring'
import { applyOrder } from '../lib/order'
import { Avatar } from './Photo'
import { photoSig, usePhotos } from '../lib/usePhotos'
import { Empty, Hero, Pill, ProgressBar, Tabs, TopBar } from './ui'
import { useDialog } from './Dialog'
import { Lightbox } from './Lightbox'
import { RubricPanel, useRubricOpen } from './Rubric'

type Scores = Record<string, number>
const sk = (cand: string, seg: string, crit: string) => `${cand}|${seg}|${crit}`

function ScoreInput({ value, onChange, disabled }: { value: number | undefined; onChange: (v: number | null) => void; disabled: boolean }) {
  const [text, setText] = useState(value === undefined ? '' : String(value))
  useEffect(() => {
    setText(value === undefined ? '' : String(value))
  }, [value])

  function commit(raw: string) {
    setText(raw)
    if (raw.trim() === '') return onChange(null)
    const n = parseFloat(raw)
    if (Number.isNaN(n)) return
    const clamped = Math.min(10, Math.max(0, Math.round(n * 100) / 100))
    if (clamped !== n) setText(String(clamped))
    onChange(clamped)
  }

  return (
    <div className={`score-input ${value === undefined ? 'unset' : ''}`}>
      <input
        type="range"
        min={0}
        max={10}
        step={0.1}
        value={value ?? 0}
        disabled={disabled}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        aria-label="score slider"
      />
      <input
        className="num"
        type="number"
        inputMode="decimal"
        min={0}
        max={10}
        step={0.1}
        placeholder="0–10"
        value={text}
        disabled={disabled}
        onChange={(e) => commit(e.target.value)}
        onBlur={() => setText(value === undefined ? '' : String(value))}
      />
    </div>
  )
}

export default function JudgeApp({ session, onSignOut }: { session: Session; onSignOut: (remote?: boolean) => void }) {
  const [snap, setSnap] = useState<JudgeSnapshot | null>(null)
  const [scores, setScores] = useState<Scores>({})
  const [tab, setTab] = useState<SegmentId>('production')
  const [zoomId, setZoomId] = useState<string | null>(null)
  const [rubricOpen, setRubricOpen] = useRubricOpen()
  const [error, setError] = useState('')
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [submitting, setSubmitting] = useState(false)
  const dialog = useDialog()
  const [openId, setOpenId] = useState<string | null>(null)
  const photos = usePhotos(session.token, snap ? `${photoSig(snap.candidates)}|${snap.judge.photo_ver ?? 0}` : '')

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [openId])

  const pending = useRef(new Map<string, SaveRow>())
  const inflight = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleError = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.auth) return onSignOut(false)
      setError(e instanceof Error ? e.message : String(e))
    },
    [onSignOut],
  )

  const load = useCallback(
    async (initial: boolean) => {
      try {
        const s = await judgeSnapshot(session.token)
        setSnap(s)
        if (initial) {
          const m: Scores = {}
          for (const r of s.scores) m[sk(r.candidate_id, r.segment, r.criterion)] = Number(r.score)
          setScores(m)
        }
        setError((cur) => (cur.startsWith('Could not refresh') ? '' : cur))
      } catch (e) {
        if (initial) handleError(e)
        else if (e instanceof ApiError && e.auth) onSignOut(false)
        else setError('Could not refresh — check your connection. Your entries are kept on screen.')
      }
    },
    [session.token, handleError, onSignOut],
  )

  useEffect(() => {
    void load(true)
    const t = setInterval(() => void load(false), 12000)
    return () => clearInterval(t)
  }, [load])

  const flush = useCallback(async () => {
    if (inflight.current || pending.current.size === 0) return
    const rows = [...pending.current.values()]
    pending.current.clear()
    inflight.current = true
    setSaveState('saving')
    try {
      await saveScores(session.token, rows)
      setSaveState(pending.current.size ? 'saving' : 'saved')
      setError('')
    } catch (e) {
      for (const r of rows) {
        const k = sk(r.candidate_id, r.segment, r.criterion)
        if (!pending.current.has(k)) pending.current.set(k, r)
      }
      setSaveState('error')
      handleError(e)
    } finally {
      inflight.current = false
      if (pending.current.size && !timer.current) timer.current = setTimeout(() => { timer.current = null; void flush() }, 400)
    }
  }, [session.token, handleError])

  const setScore = (cand: string, seg: SegmentId, crit: string, v: number | null) => {
    setScores((prev) => {
      const next = { ...prev }
      if (v === null) delete next[sk(cand, seg, crit)]
      else next[sk(cand, seg, crit)] = v
      return next
    })
    pending.current.set(sk(cand, seg, crit), { candidate_id: cand, segment: seg, criterion: crit, score: v })
    setSaveState('saving')
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      timer.current = null
      void flush()
    }, 600)
  }

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (pending.current.size) e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  const settings = snap?.settings ?? {}
  const cands = snap?.candidates ?? []
  const isOpen = (r: RoundId) => settings[ROUNDS[r].settingKey] === 'true'
  const isSubmitted = (r: RoundId) => !!snap?.submissions.some((s) => s.round === r)
  const scopeFor = (r: RoundId): Candidate[] => (r === 'round2' ? cands.filter((c) => c.is_finalist) : cands)
  // each part (segment) can have its own running order, set by the admin
  // Round 2 parts (Q&A, Posture) have no sequence until the Top 3 are determined; the list is then the finalists only.
  const seqFor = (list: Candidate[], seg: SegmentId): Candidate[] => {
    if (SEGMENTS[seg].round === 'round2' && !cands.some((c) => c.is_finalist)) return []
    return applyOrder(list, snap?.orders?.[seg])
  }

  const progress = useMemo(() => {
    const out = {} as Record<RoundId, { have: number; need: number }>
    for (const r of Object.keys(ROUNDS) as RoundId[]) {
      const scope = r === 'round2' ? cands.filter((c) => c.is_finalist) : cands
      let have = 0
      for (const c of scope)
        for (const seg of ROUNDS[r].segments) for (const cr of SEGMENTS[seg].criteria) if (scores[sk(c.id, seg, cr.id)] !== undefined) have++
      out[r] = { have, need: scope.length * criteriaCount(r) }
    }
    return out
  }, [cands, scores])

  if (!snap) {
    return (
      <div className="center-screen">
        {error ? <div className="alert error">{error}</div> : <div className="spinner" aria-label="Loading" />}
        {error && <button className="btn" onClick={() => onSignOut(false)}>Back to sign-in</button>}
      </div>
    )
  }

  const seg = SEGMENTS[tab]
  const round = seg.round
  const open = isOpen(round)
  const submitted = isSubmitted(round)
  const locked = !open || submitted
  const scope = seqFor(scopeFor(round), tab)
  const prog = progress[round]
  const complete = prog.need > 0 && prog.have === prog.need

  async function doSubmit() {
    if (!complete) return
    if (!(await dialog({ title: `Submit your ${ROUNDS[round].label} scores?`, message: 'This is final — you will not be able to change them unless the admin reopens your sheet.', confirmLabel: 'Submit scores' }))) return
    setSubmitting(true)
    try {
      if (timer.current) { clearTimeout(timer.current); timer.current = null }
      while (inflight.current) await new Promise((r) => setTimeout(r, 100))
      await flush()
      await submitRound(session.token, round)
      await load(false)
    } catch (e) {
      handleError(e)
    } finally {
      setSubmitting(false)
    }
  }

  const tabs = SEGMENT_ORDER.map((id) => {
    const r = SEGMENTS[id].round
    const sc = scopeFor(r)
    let have = 0
    for (const c of sc) for (const cr of SEGMENTS[id].criteria) if (scores[sk(c.id, id, cr.id)] !== undefined) have++
    const need = sc.length * SEGMENTS[id].criteria.length
    const done = need > 0 && have === need
    return {
      id,
      group: ROUNDS[r].label,
      label: SEGMENTS[id].short,
      badge: need === 0 ? '—' : done ? '✓' : `${have}/${need}`,
    }
  })

  const groups: Gender[] = ['Mr', 'Ms']
  const ordered = groups.flatMap((g) => scope.filter((c) => c.gender === g))
  const sheetIdx = openId ? ordered.findIndex((c) => c.id === openId) : -1
  const sheetCand = sheetIdx >= 0 ? ordered[sheetIdx] : null
  const prevCand = sheetIdx > 0 ? ordered[sheetIdx - 1] : null
  const nextCand = sheetIdx >= 0 && sheetIdx < ordered.length - 1 ? ordered[sheetIdx + 1] : null
  const sheetVals = sheetCand ? seg.criteria.map((cr) => scores[sk(sheetCand.id, tab, cr.id)]) : []
  const sheetHave = sheetVals.filter((v) => v !== undefined).length
  const sheetDone = !!sheetCand && sheetHave === seg.criteria.length
  const sheetScore = sheetDone ? ((sheetVals as number[]).reduce((a, b) => a + b, 0) / sheetVals.length) * 10 : null

  const lbItems = ordered.map((c) => ({ id: c.id, number: c.number, name: c.name, sub: [c.gender === 'Mr' ? 'Mr. SCS' : 'Ms. SCS', c.program, c.year_level].filter(Boolean).join(' · '), src: photos.candidates[c.id] }))
  const lbIndex = zoomId ? lbItems.findIndex((i) => i.id === zoomId) : -1
  const isGallery = tab === 'photogenic'

  return (
    <div className="app">
      <TopBar
        title="Judge scoring room"
        subtitle={`${snap.judge.name} · Mr. & Ms. SCS 2026`}
        right={
          <>
            {photos.judges[snap.judge.id] && <Avatar className="topbar-avatar" src={photos.judges[snap.judge.id]} name={snap.judge.name} size={34} />}
            <span className={`save-state ${saveState}`}>
              {saveState === 'saving' && 'Saving…'}
              {saveState === 'saved' && '✓ All changes saved'}
              {saveState === 'error' && (
                <button className="link" onClick={() => void flush()}>
                  Save failed — retry
                </button>
              )}
            </span>
            <button className="btn ghost" onClick={() => onSignOut()}>
              Sign out
            </button>
          </>
        }
      />

      <main className={`container ${sheetCand ? 'wide' : ''}`}>
        {!sheetCand && (
          <>
            <Hero kicker="Judges’ Scoring Room" />
            {error && <div className="alert error">{error}</div>}

            <Tabs fit tabs={tabs} value={tab} onChange={(t) => { setOpenId(null); setTab(t) }} />

            <section className="segment-head">
              <div>
                <h2>{seg.label}</h2>
                <p className="muted">Attire: {seg.attire}</p>
              </div>
              <div className="segment-status">
                {submitted ? <Pill tone="good">Submitted · final</Pill> : open ? <Pill tone="azure">Open for scoring</Pill> : <Pill tone="warn">Closed by admin</Pill>}
                <ProgressBar have={prog.have} need={prog.need} />
              </div>
            </section>

            <div className="scale-note">
              Choose a candidate to open their scoresheet. Score every criterion from <b>0</b> to <b>10</b> (decimals allowed). The segment score is the average of the criteria, shown out of 100.
              {round === 'round2' && ' Round 1 scores are not carried over into Round 2.'}
            </div>
          </>
        )}
        {sheetCand && error && <div className="alert error">{error}</div>}

        {!open && !submitted && <div className="alert warn">This round is not open yet. You’ll be able to score as soon as the admin opens it.</div>}
        {submitted && <div className="alert good">You submitted this round. Scores are locked. If a correction is needed, ask the admin to reopen your sheet.</div>}

        {sheetCand ? (
          <div className={`sheet-layout ${rubricOpen ? 'with-rubric' : ''}`}>
          <section className="sheet">
            <button className="btn ghost sheet-back" onClick={() => setOpenId(null)}>
              ← All candidates
            </button>
            <article className={`card cand sheet-card ${sheetDone ? 'done' : ''}`}>
              <header className="sheet-head">
                <div className="sheet-photo">
                  <button type="button" className="photo-zoom" onClick={() => setZoomId(sheetCand.id)} title="Tap to enlarge photo" aria-label={`Enlarge photo of ${sheetCand.name}`}>
                    <Avatar src={photos.candidates[sheetCand.id]} name={sheetCand.name} shape="portrait" size={isGallery ? 128 : 84} />
                    <span className="zoom-badge" aria-hidden>⤢</span>
                  </button>
                  <div className="sheet-no">{sheetCand.number}</div>
                </div>
                <div className="cand-meta">
                  <div className="sheet-kicker">
                    {sheetCand.gender === 'Mr' ? 'Mr. SCS' : 'Ms. SCS'} · {seg.short}
                  </div>
                  <div className="sheet-name">{sheetCand.name}</div>
                  <div className="sheet-sub">{[sheetCand.program, sheetCand.year_level].filter(Boolean).join(' · ') || 'SCS'}</div>
                </div>
                <div className="cand-total" title="Segment score out of 100">
                  <b>{fmt(sheetScore, 1)}</b>
                  <span>/100</span>
                </div>
              </header>
              <div className="sheet-attire">
                <span>Attire</span> {seg.attire}
              </div>
              <div className="criteria">
                {seg.criteria.map((cr) => (
                  <div key={cr.id} className="criterion">
                    <div className="crit-label">
                      <span>{cr.label}</span>
                      <small>{cr.hint}</small>
                    </div>
                    <ScoreInput value={scores[sk(sheetCand.id, tab, cr.id)]} disabled={locked} onChange={(v) => setScore(sheetCand.id, tab, cr.id, v)} />
                  </div>
                ))}
              </div>
            </article>
          </section>
          <RubricPanel seg={seg} open={rubricOpen} onToggle={setRubricOpen} />
          </div>
        ) : scope.length === 0 ? (
          <Empty>{round === 'round2' ? 'The Top 3 have not been determined yet. Q&A and Posture appear here, in the admin’s sequence, once the finalists are announced.' : 'No candidates have been added yet.'}</Empty>
        ) : (
          groups.map((g) => {
            const list = scope.filter((c) => c.gender === g)
            if (!list.length) return null
            return (
              <section key={g} className="group">
                <h3 className="group-title">{GENDER_LABEL[g]}</h3>
                {isGallery ? (
                  <div className="gallery">
                    {list.map((c) => {
                      const v = scores[sk(c.id, tab, seg.criteria[0].id)]
                      return (
                        <article key={c.id} className={`gal-card ${v !== undefined ? 'done' : ''}`}>
                          <button type="button" className="gal-photo" onClick={() => setZoomId(c.id)} aria-label={`Enlarge photo of ${c.name}`}>
                            <Avatar src={photos.candidates[c.id]} name={c.name} shape="portrait" size={150} />
                            <span className="roster-no">{c.number}</span>
                            <span className="zoom-badge" aria-hidden>⤢ Enlarge</span>
                          </button>
                          <div className="gal-name">{c.name}</div>
                          <div className="roster-sub">{[c.program, c.year_level].filter(Boolean).join(' · ') || 'SCS'}</div>
                          <button className="btn sm gal-score" onClick={() => setOpenId(c.id)}>
                            {v !== undefined ? `Scored · ${fmt(v * 10, 1)}/100` : 'Score'}
                          </button>
                        </article>
                      )
                    })}
                  </div>
                ) : (
                <div className="roster">
                  {list.map((c) => {
                    const vals = seg.criteria.map((cr) => scores[sk(c.id, tab, cr.id)])
                    const have = vals.filter((v) => v !== undefined).length
                    const all = have === vals.length
                    const segScore = all ? (((vals as number[]).reduce((a, b) => a + b, 0) / vals.length) * 10) : null
                    return (
                      <button key={c.id} className={`roster-card ${all ? 'done' : have ? 'part' : ''}`} onClick={() => setOpenId(c.id)}>
                        <span className="roster-photo">
                          <Avatar src={photos.candidates[c.id]} name={c.name} shape="portrait" size={56} />
                          <span className="roster-no">{c.number}</span>
                        </span>
                        <span className="roster-meta">
                          <span className="roster-name">{c.name}</span>
                          <span className="roster-sub">{[c.program, c.year_level].filter(Boolean).join(' · ') || 'SCS'}</span>
                          <span className="roster-prog">
                            <span className="roster-track">
                              <span style={{ width: `${(have / vals.length) * 100}%` }} />
                            </span>
                            <em>{all ? 'Scored' : `${have}/${vals.length}`}</em>
                          </span>
                        </span>
                        <span className="roster-score">
                          <b>{fmt(segScore, 1)}</b>
                          <small>/100</small>
                        </span>
                        <span className="roster-go" aria-hidden>›</span>
                      </button>
                    )
                  })}
                </div>
                )}
              </section>
            )
          })
        )}

        {!sheetCand && scope.length > 0 && (
          <div className="submit-bar no-print">
            <div>
              <b>{ROUNDS[round].label}</b>
              <div className="muted tiny">
                {submitted
                  ? 'Submitted'
                  : complete
                    ? 'All criteria scored — ready to submit.'
                    : `${prog.need - prog.have} criteria still need a score across ${ROUNDS[round].segments.map((s) => SEGMENTS[s].short).join(', ')}.`}
              </div>
            </div>
            <button className="btn primary" disabled={!open || submitted || !complete || submitting || saveState === 'error'} onClick={() => void doSubmit()}>
              {submitting ? 'Submitting…' : submitted ? 'Submitted' : `Submit ${ROUNDS[round].label.split(' · ')[0]}`}
            </button>
          </div>
        )}

        {sheetCand && (
          <div className="submit-bar sheet-bar no-print">
            <button className="btn" disabled={!prevCand} onClick={() => prevCand && setOpenId(prevCand.id)}>
              ← {prevCand ? candNo(prevCand) : 'Prev'}
            </button>
            <button className="btn primary" onClick={() => setOpenId(null)}>
              Done · {sheetHave}/{seg.criteria.length}
            </button>
            <button className="btn" disabled={!nextCand} onClick={() => nextCand && setOpenId(nextCand.id)}>
              {nextCand ? candNo(nextCand) : 'Next'} →
            </button>
          </div>
        )}
      </main>
      {lbIndex >= 0 && (
        <Lightbox
          items={lbItems}
          index={lbIndex}
          onIndex={(i) => setZoomId(lbItems[i].id)}
          onClose={() => setZoomId(null)}
          onScore={(id) => {
            setZoomId(null)
            setOpenId(id)
          }}
        />
      )}
    </div>
  )
}
