import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

export interface ConfirmOpts {
  title: string
  message?: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  /** User must type this exact text before the confirm button enables. */
  requireText?: string
  /** Read-only value shown in a selectable box (e.g. a key to copy). */
  value?: string
  /** Hide the cancel button (info popup). */
  hideCancel?: boolean
}

type Ctx = (o: ConfirmOpts) => Promise<boolean>
const DialogCtx = createContext<Ctx | null>(null)

/** Promise-based in-app replacement for window.confirm / prompt / alert. */
export function useDialog() {
  const c = useContext(DialogCtx)
  if (!c) throw new Error('DialogProvider missing')
  return c
}

export function DialogProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null)
  const [typed, setTyped] = useState('')
  const okRef = useRef<HTMLButtonElement>(null)

  const ask = useCallback<Ctx>(
    (o) =>
      new Promise((resolve) => {
        setTyped('')
        setOpen({ ...o, resolve })
      }),
    [],
  )

  const close = useCallback(
    (v: boolean) => {
      open?.resolve(v)
      setOpen(null)
    },
    [open],
  )

  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close(false)
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, close])

  const blocked = !!open?.requireText && typed.trim() !== open.requireText

  return (
    <DialogCtx.Provider value={ask}>
      {children}
      {open && (
        <div className="modal-back" role="alertdialog" aria-modal="true" aria-label={open.title} onClick={() => close(false)}>
          <form
            className="modal dialog"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault()
              if (!blocked) close(true)
            }}
          >
            <h3 className={open.danger ? 'dialog-danger' : ''}>{open.title}</h3>
            {open.message && <div className="dialog-msg">{open.message}</div>}
            {open.value && <input className="dialog-value" readOnly value={open.value} onFocus={(e) => e.currentTarget.select()} autoFocus />}
            {open.requireText && (
              <label className="field dialog-type">
                <span>Type {open.requireText} to confirm</span>
                <input autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
              </label>
            )}
            <div className="modal-actions">
              {!open.hideCancel && (
                <button type="button" className="btn" onClick={() => close(false)}>
                  {open.cancelLabel ?? 'Cancel'}
                </button>
              )}
              <button ref={okRef} className={`btn ${open.danger ? 'danger solid' : 'primary'}`} disabled={blocked} autoFocus={!open.requireText && !open.value}>
                {open.confirmLabel ?? 'OK'}
              </button>
            </div>
          </form>
        </div>
      )}
    </DialogCtx.Provider>
  )
}
