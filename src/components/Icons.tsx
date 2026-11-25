import type { ButtonHTMLAttributes, ReactNode } from 'react'

const P = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const

export const IconEye = () => (
  <svg {...P}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>
)
export const IconEyeOff = () => (
  <svg {...P}><path d="M17.9 17.9A10.4 10.4 0 0 1 12 19C5.6 19 2 12 2 12a18 18 0 0 1 4.1-5.1M9.9 5.2A9.7 9.7 0 0 1 12 5c6.4 0 10 7 10 7a18 18 0 0 1-2.2 3.2" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M2 2l20 20" /></svg>
)
export const IconCopy = () => (
  <svg {...P}><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h8" /></svg>
)
export const IconCheck = () => (
  <svg {...P}><path d="M20 6 9 17l-5-5" /></svg>
)
export const IconCamera = () => (
  <svg {...P}><path d="M14.5 4h-5L8 6H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-3Z" /><circle cx="12" cy="13" r="3.5" /></svg>
)
export const IconTrash = () => (
  <svg {...P}><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6" /></svg>
)

/** Compact icon-only button with tooltip + accessible name. */
export function IconBtn({ label, children, tone, ...rest }: { label: string; children: ReactNode; tone?: 'danger' | 'good' } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={`icon-btn ${tone ?? ''}`} title={label} aria-label={label} {...rest}>
      {children}
    </button>
  )
}
