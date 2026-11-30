import { supabase } from './supabase'
import type { AdminSnapshot, JudgeSnapshot, Photos } from './types'
import type { RoundId } from './config'

export class ApiError extends Error {
  auth: boolean
  constructor(message: string, auth = false) {
    super(message)
    this.auth = auth
  }
}

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(`scs_pageant_${fn}`, args)
  if (error) {
    const auth = error.code === '28000' || /session expired/i.test(error.message)
    let msg = error.message
    if (/could not find the function|schema cache/i.test(msg)) {
      msg = 'Database is not set up yet. Run supabase/schema.sql in the Supabase SQL Editor.'
    }
    throw new ApiError(msg, auth)
  }
  return data as T
}

// ---- auth
export const loginAdmin = (passcode: string) =>
  rpc<{ token: string; role: 'admin' }>('login_admin', { p_passcode: passcode })
export const loginJudge = (key: string) =>
  rpc<{ token: string; role: 'judge'; judge: { id: string; name: string } }>('login_judge', { p_key: key })
export const logout = (token: string) => rpc<void>('logout', { p_token: token }).catch(() => undefined)

// ---- judge
export const judgeSnapshot = (token: string) => rpc<JudgeSnapshot>('judge_snapshot', { p_token: token })
export interface SaveRow {
  candidate_id: string
  segment: string
  criterion: string
  score: number | null
}
export const saveScores = (token: string, rows: SaveRow[]) =>
  rpc<{ saved: number }>('save_scores', { p_token: token, p_rows: rows })
export const submitRound = (token: string, round: RoundId) =>
  rpc<{ submitted: boolean }>('submit_round', { p_token: token, p_round: round })

// ---- admin
export const adminSnapshot = (token: string) => rpc<AdminSnapshot>('admin_snapshot', { p_token: token })
export const adminReorderCandidates = (token: string, ids: string[]) =>
  rpc<void>('admin_reorder_candidates', { p_token: token, p_ids: ids })
export const adminSetSegmentOrder = (token: string, segment: string, ids: string[]) =>
  rpc<void>('admin_set_segment_order', { p_token: token, p_segment: segment, p_ids: ids })
export const adminSaveCandidate = (
  token: string,
  c: { id?: string; number: number; name: string; gender: string; program?: string; year_level?: string },
) => rpc<string>('admin_save_candidate', { p_token: token, p: c })
export const adminDeleteCandidate = (token: string, id: string) =>
  rpc<void>('admin_delete_candidate', { p_token: token, p_id: id })
export const adminCreateJudge = (token: string, name: string) =>
  rpc<{ id: string; access_key: string }>('admin_create_judge', { p_token: token, p_name: name })
export const adminRegenKey = (token: string, judge: string) =>
  rpc<string>('admin_regen_key', { p_token: token, p_judge: judge })
export const adminUpdateJudge = (token: string, judge: string, name: string, active: boolean) =>
  rpc<void>('admin_update_judge', { p_token: token, p_judge: judge, p_name: name, p_active: active })
export const adminDeleteJudge = (token: string, judge: string) =>
  rpc<void>('admin_delete_judge', { p_token: token, p_judge: judge })
export const adminSetSetting = (token: string, key: string, value: string) =>
  rpc<void>('admin_set_setting', { p_token: token, p_key: key, p_value: value })
export const adminSetFinalists = (token: string, ids: string[]) =>
  rpc<void>('admin_set_finalists', { p_token: token, p_ids: ids })
export const adminSetVotes = (token: string, cand: string, people: number, faculty: number) =>
  rpc<void>('admin_set_votes', { p_token: token, p_cand: cand, p_people: people, p_faculty: faculty })
export const adminReopen = (token: string, judge: string, round: RoundId) =>
  rpc<void>('admin_reopen', { p_token: token, p_judge: judge, p_round: round })
export const adminChangePasscode = (token: string, pass: string) =>
  rpc<void>('admin_change_passcode', { p_token: token, p_new: pass })
export const adminClearScores = (token: string) => rpc<void>('admin_clear_scores', { p_token: token })

// ---- photos
export const getPhotos = (token: string) => rpc<Photos>('get_photos', { p_token: token })
export const adminSetPhoto = (token: string, kind: 'candidate' | 'judge', id: string, photo: string | null) =>
  rpc<void>('admin_set_photo', { p_token: token, p_kind: kind, p_id: id, p_photo: photo })

// ---- Faculty Choice (links)
export const adminCreateFacultyLink = (token: string, name: string) =>
  rpc<{ id: string; link_token: string }>('admin_create_faculty_link', { p_token: token, p_name: name })
export const adminResetFacultyLink = (token: string, id: string) =>
  rpc<void>('admin_reset_faculty_link', { p_token: token, p_id: id })

export interface FacultyInfo {
  faculty_name: string
  used: boolean
  candidates: { id: string; number: number; name: string; gender: 'Mr' | 'Ms'; program: string | null; year_level: string | null }[]
  photos?: Record<string, string>
}
export const facultyInfo = (link: string) => rpc<FacultyInfo>('faculty_info', { p_link: link })
export const facultyVote = (link: string, mister: string, miss: string) =>
  rpc<{ voted: boolean; faculty_name: string }>('faculty_vote', { p_link: link, p_mister: mister, p_miss: miss })
