import type { ScoreIndex } from '../lib/scoring'
import type { AdminSnapshot, Candidate, Judge, Photos } from '../lib/types'

export interface AdminCtx {
  token: string
  snap: AdminSnapshot
  idx: ScoreIndex
  /** Active judges only — these are the ones counted in tabulation. */
  judges: Judge[]
  cands: Candidate[]
  photos: Photos
  reload: () => Promise<void>
  /** Runs an API call, surfaces errors, then refreshes. Returns true on success. */
  run: (fn: () => Promise<unknown>) => Promise<boolean>
}
