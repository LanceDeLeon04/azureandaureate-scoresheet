import { useCallback, useEffect, useRef, useState } from 'react'
import { IconBtn, IconCamera, IconTrash } from './Icons'

export type PhotoShape = 'portrait' | 'round'

const SPEC: Record<PhotoShape, { w: number; h: number; outW: number; outH: number }> = {
  portrait: { w: 280, h: 350, outW: 400, outH: 500 }, // 4:5 candidate portrait
  round: { w: 300, h: 300, outW: 256, outH: 256 }, // 1:1 judge headshot
}

function initials(name: string) {
  return name
    .replace(/\b(prof|dr|mr|ms|mrs|engr|atty)\.?\s/gi, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')
}

/** Photo or initials placeholder. */
export function Avatar({ src, name, shape = 'round', size = 40, className = '' }: { src?: string | null; name: string; shape?: PhotoShape; size?: number; className?: string }) {
  const h = shape === 'portrait' ? Math.round(size * 1.25) : size
  return (
    <span className={`avatar ${shape} ${className}`} style={{ width: size, height: h, fontSize: size * 0.38 }}>
      {src ? <img src={src} alt={name} draggable={false} /> : <span aria-hidden>{initials(name) || '•'}</span>}
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* Crop dialog: drag to pan, slider / wheel / pinch to zoom.            */
/* ------------------------------------------------------------------ */

function CropDialog({ file, shape, onCancel, onDone }: { file: File; shape: PhotoShape; onCancel: () => void; onDone: (dataUrl: string) => void }) {
  const { w: W, h: H, outW, outH } = SPEC[shape]
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [err, setErr] = useState('')
  const [zoom, setZoom] = useState(1)
  const [pos, setPos] = useState({ x: 0, y: 0 }) // image top-left inside the frame, px
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ dist: number; zoom: number } | null>(null)

  const base = img ? Math.max(W / img.naturalWidth, H / img.naturalHeight) : 1 // "cover" scale
  const scale = base * zoom

  const clamp = useCallback(
    (x: number, y: number, s: number) => {
      if (!img) return { x, y }
      const iw = img.naturalWidth * s
      const ih = img.naturalHeight * s
      return { x: Math.min(0, Math.max(W - iw, x)), y: Math.min(0, Math.max(H - ih, y)) }
    },
    [img, W, H],
  )

  useEffect(() => {
    let live = true // ignore callbacks from a superseded effect run (StrictMode double-invoke)
    const url = URL.createObjectURL(file)
    const el = new Image()
    el.onload = () => {
      if (!live) return
      setErr('')
      setImg(el)
      const b = Math.max(W / el.naturalWidth, H / el.naturalHeight)
      setPos({ x: (W - el.naturalWidth * b) / 2, y: (H - el.naturalHeight * b) / 2 })
    }
    el.onerror = () => live && setErr('That file could not be read as an image.')
    el.src = url
    return () => {
      live = false
      URL.revokeObjectURL(url)
    }
  }, [file, W, H])

  /** Zoom around the frame centre so the subject stays put. */
  const applyZoom = useCallback(
    (next: number) => {
      if (!img) return
      const z = Math.min(4, Math.max(1, next))
      setZoom(z)
      setPos((p) => {
        const s0 = base * zoom
        const s1 = base * z
        const cx = (W / 2 - p.x) / s0
        const cy = (H / 2 - p.y) / s0
        return clamp(W / 2 - cx * s1, H / 2 - cy * s1, s1)
      })
    },
    [img, base, zoom, W, H, clamp],
  )

  function down(e: React.PointerEvent) {
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom }
    }
  }
  function move(e: React.PointerEvent) {
    const prev = pointers.current.get(e.pointerId)
    if (!prev) return
    const cur = { x: e.clientX, y: e.clientY }
    pointers.current.set(e.pointerId, cur)
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()]
      applyZoom((pinch.current.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.current.dist)
    } else if (pointers.current.size === 1) {
      setPos((p) => clamp(p.x + cur.x - prev.x, p.y + cur.y - prev.y, scale))
    }
  }
  function up(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) pinch.current = null
  }

  function confirm() {
    if (!img) return
    const c = document.createElement('canvas')
    c.width = outW
    c.height = outH
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#fff' // flatten transparent PNGs
    ctx.fillRect(0, 0, outW, outH)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, -pos.x / scale, -pos.y / scale, W / scale, H / scale, 0, 0, outW, outH)
    onDone(c.toDataURL('image/jpeg', 0.82))
  }

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onCancel()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onCancel])

  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-label="Crop photo" onClick={onCancel}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>Crop photo</h3>
        <p className="muted tiny">Drag to reposition · slider, scroll wheel or pinch to zoom.</p>
        {err ? (
          <div className="alert error">{err}</div>
        ) : (
          <div
            className={`crop-frame ${shape}`}
            style={{ width: W, height: H }}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onWheel={(e) => applyZoom(zoom - e.deltaY * 0.0015)}
          >
            {img && (
              <img
                src={img.src}
                alt=""
                draggable={false}
                style={{ width: img.naturalWidth * scale, height: img.naturalHeight * scale, transform: `translate(${pos.x}px, ${pos.y}px)` }}
              />
            )}
            <span className="crop-grid" aria-hidden />
          </div>
        )}
        <label className="crop-zoom">
          <span>−</span>
          <input type="range" min={1} max={4} step={0.01} value={zoom} disabled={!img} onChange={(e) => applyZoom(parseFloat(e.target.value))} aria-label="Zoom" />
          <span>+</span>
        </label>
        <div className="modal-actions">
          <button className="btn" onClick={onCancel}>
            Cancel
          </button>
          <button className="btn primary" disabled={!img} onClick={confirm}>
            Use this crop
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * Photo picker for admin forms. Shows the current photo, lets the admin choose a file,
 * crop it, and reports the cropped JPEG (data URL) — or null for "remove" — via onChange.
 */
export function PhotoField({
  value,
  name,
  shape,
  size = 72,
  onChange,
  disabled,
}: {
  value: string | null | undefined
  name: string
  shape: PhotoShape
  size?: number
  onChange: (dataUrl: string | null) => void
  disabled?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [err, setErr] = useState('')

  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = '' // allow re-picking the same file
    if (!f) return
    if (!f.type.startsWith('image/')) return setErr('Please choose an image file.')
    if (f.size > 15 * 1024 * 1024) return setErr('Image is over 15 MB — pick a smaller one.')
    setErr('')
    setFile(f)
  }

  return (
    <div className="photo-field">
      <button type="button" className="photo-pick" disabled={disabled} onClick={() => input.current?.click()} title={value ? 'Change photo' : 'Add photo'}>
        <Avatar src={value} name={name || '?'} shape={shape} size={size} />
        <span className="photo-pick-badge">{value ? '✎' : '+'}</span>
      </button>
      <div className="photo-actions">
        <IconBtn label={value ? 'Replace photo' : 'Add photo'} disabled={disabled} onClick={() => input.current?.click()}>
          <IconCamera />
        </IconBtn>
        {value && (
          <IconBtn label="Remove photo" tone="danger" disabled={disabled} onClick={() => onChange(null)}>
            <IconTrash />
          </IconBtn>
        )}
        {err && <span className="tiny photo-err">{err}</span>}
      </div>
      <input ref={input} type="file" accept="image/*" hidden onChange={pick} />
      {file && (
        <CropDialog
          file={file}
          shape={shape}
          onCancel={() => setFile(null)}
          onDone={(d) => {
            setFile(null)
            onChange(d)
          }}
        />
      )}
    </div>
  )
}
