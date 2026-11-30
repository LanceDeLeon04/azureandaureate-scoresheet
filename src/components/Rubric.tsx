import { useEffect, useState } from 'react'
import { SCORING_GUIDE, segmentWeightNote, type SegmentDef } from '../lib/config'

const KEY = 'scs_rubric_open'

/** Open/closed state remembered per device (best effort). Defaults to open on wide screens. */
export function useRubricOpen(): [boolean, (v: boolean) => void] {
  const [open, setOpen] = useState(() => {
    try {
      const v = localStorage.getItem(KEY)
      if (v !== null) return v === '1'
    } catch {
      /* storage unavailable */
    }
    return window.innerWidth >= 1000
  })
  const set = (v: boolean) => {
    setOpen(v)
    try {
      localStorage.setItem(KEY, v ? '1' : '0')
    } catch {
      /* ignore */
    }
  }
  return [open, set]
}

/** Collapsible side panel with the judging rubric for the segment being scored. */
export function RubricPanel({ seg, open, onToggle }: { seg: SegmentDef; open: boolean; onToggle: (v: boolean) => void }) {
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && window.innerWidth < 1000 && onToggle(false)
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onToggle])
  const [guideOpen, setGuideOpen] = useState(true)
  const each = Math.round((100 / seg.criteria.length) * 10) / 10

  return (
    <>
      {open && <div className="rubric-scrim" onClick={() => onToggle(false)} aria-hidden />}
      <aside className={`rubric ${open ? 'open' : 'closed'}`} aria-label="Judging rubric">
        <button type="button" className="rubric-tab" aria-expanded={open} onClick={() => onToggle(!open)} title={open ? 'Hide rubric' : 'Show rubric'}>
          <span className="rubric-chev" aria-hidden>{open ? '›' : '‹'}</span>
          <span className="rubric-tab-text">Rubric</span>
        </button>
        {open && (
          <div className="rubric-body">
            <div className="rubric-head">
              <div>
                <p className="rubric-kicker">Judging rubric</p>
                <h3>{seg.label}</h3>
              </div>
              <button type="button" className="rubric-close" onClick={() => onToggle(false)} aria-label="Collapse rubric">
                ✕
              </button>
            </div>
            <p className="rubric-weight">{segmentWeightNote(seg.id)}</p>
            <div className="rubric-attire">
              <span>Attire / basis</span>
              {seg.attire}
            </div>

            <h4>Criteria</h4>
            <ol className="rubric-crit">
              {seg.criteria.map((c) => (
                <li key={c.id}>
                  <div>
                    <b>{c.label}</b>
                    <em>{seg.criteria.length > 1 ? `${each}%` : '100%'}</em>
                  </div>
                  <p>{c.hint}</p>
                </li>
              ))}
            </ol>

            <button type="button" className="rubric-sub" aria-expanded={guideOpen} onClick={() => setGuideOpen(!guideOpen)}>
              <span>Scoring guide (0–10 per criterion)</span>
              <span aria-hidden>{guideOpen ? '−' : '+'}</span>
            </button>
            {guideOpen && (
              <ul className="rubric-guide">
                {SCORING_GUIDE.map((g) => (
                  <li key={g.range}>
                    <b>{g.range}</b>
                    <div>
                      <strong>{g.label}</strong>
                      <p>{g.note}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="rubric-foot">
              Decimals are allowed. {seg.criteria.length > 1 ? `The segment score is the average of the ${seg.criteria.length} criteria, shown out of 100.` : 'The segment score is this single criterion, shown out of 100.'}
            </p>
          </div>
        )}
      </aside>
    </>
  )
}
