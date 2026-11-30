import type { Gender, RoundId, SegmentId } from './config'

export interface Candidate {
  id: string
  number: number
  name: string
  gender: Gender
  program: string | null
  year_level: string | null
  is_finalist: boolean
  people_choice_votes?: number
  faculty_choice_votes?: number
  photo_ver?: number
  sort_order?: number
}

export interface Judge {
  id: string
  name: string
  access_key: string
  is_active: boolean
  created_at: string
  photo_ver?: number
}

export interface ScoreRow {
  judge_id: string
  candidate_id: string
  segment: SegmentId
  criterion: string
  score: number
}

export interface Submission {
  judge_id: string
  round: RoundId
  submitted_at: string
}

export interface FacultyLink {
  id: string
  faculty_name: string
  link_token: string
  created_at: string
  used_at: string | null
  mister_id: string | null
  miss_id: string | null
}

export type SettingsMap = Record<string, string>

export interface AdminSnapshot {
  settings: SettingsMap
  candidates: Candidate[]
  judges: Judge[]
  faculty_links: FacultyLink[]
  orders?: Record<string, string[]>
  scores: ScoreRow[]
  submissions: Submission[]
  server_time: string
}

export interface JudgeSnapshot {
  judge: { id: string; name: string; photo_ver?: number }
  settings: SettingsMap
  candidates: Candidate[]
  scores: Omit<ScoreRow, 'judge_id'>[]
  submissions: { round: RoundId; submitted_at: string }[]
  /** Per-segment candidate running order (candidate ids). Missing = default order. */
  orders?: Record<string, string[]>
}

export interface Session {
  token: string
  role: 'admin' | 'judge'
  judgeName?: string
}

export interface Photos {
  candidates: Record<string, string>
  judges: Record<string, string>
}
