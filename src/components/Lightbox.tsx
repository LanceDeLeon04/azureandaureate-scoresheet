import { useEffect, useState } from 'react'
import { Avatar } from './Photo'

export interface LightboxItem {
  id: string
  number: number
  name: string
  sub: string
  src?: string | null
}

/** Full-screen photo viewer: prev/next (buttons, arrow keys), zoom toggle, Esc to close. */
export function Lightbox({ items, index, onIndex, onClose, onScore }: { items: LightboxItem[]; index: number; onIndex: (i: number) => void; onClose: () => void; onScore?: (id: string) => void }) {
  const [zoom, setZoom] = useState(false)
  const it = items[index]
  const prev = () => index > 0 && (setZoom(false), onIndex(index - 1))
  const next = () => index < items.length - 1 && (setZoom(false), onIndex(index + 1))

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowLeft') prev()
      else if (e.key === 'ArrowRight') next()
    }
    window.addEventListener('keydown', k)
    const o = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', k)
      document.body.style.overflow = o
    }
  })

  if (!it) return null
  return (
    <div className="lb" role="dialog" aria-modal="true" aria-label={`Photo of ${it.name}`} onClick={onClose}>
      <header className="lb-top" onClick={(e) => e.stopPropagation()}>
        <div className="lb-title">
          <span className="lb-no">{it.number}</span>
          <div>
            <b>{it.name}</b>
            <small>{it.sub}</small>
          </div>
        </div>
        <div className="lb-actions">
          {it.src && (
            <button className="lb-btn" onClick={() => setZoom(!zoom)} aria-pressed={zoom}>
              {zoom ? 'Fit to screen' : 'Zoom in'}
            </button>
          )}
          {onScore && (
            <button className="lb-btn gold" onClick={() => onScore(it.id)}>
              Score this candidate
            </button>
          )}
          <button className="lb-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
      </header>

      <div className={`lb-stage ${zoom ? 'zoomed' : ''}`} onClick={(e) => e.stopPropagation()}>
        {it.src ? (
          <img src={it.src} alt={it.name} draggable={false} onClick={() => setZoom(!zoom)} />
        ) : (
          <div className="lb-none">
            <Avatar name={it.name} shape="portrait" size={200} />
            <p>No photo uploaded for this candidate.</p>
          </div>
        )}
      </div>

      <button className="lb-nav prev" disabled={index === 0} onClick={(e) => (e.stopPropagation(), prev())} aria-label="Previous candidate">
        ‹
      </button>
      <button className="lb-nav next" disabled={index === items.length - 1} onClick={(e) => (e.stopPropagation(), next())} aria-label="Next candidate">
        ›
      </button>
      <footer className="lb-foot" onClick={(e) => e.stopPropagation()}>
        {index + 1} / {items.length} · ← → to browse · Esc to close
      </footer>
    </div>
  )
}
