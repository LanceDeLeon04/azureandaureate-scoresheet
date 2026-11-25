import {
  ADVANCE_PER_CATEGORY,
  R1_WEIGHTS,
  R2_WEIGHTS,
  ROUNDS,
  SEGMENTS,
  criteriaCount,
  type Gender,
  type RoundId,
  type SegmentId,
} from './config'
import type { Candidate, Judge, ScoreRow } from './types'

const EPS = 1e-6

export type ScoreIndex = Map<string, number>

const key = (j: string, c: string, s: string, cr: string) => `${j}|${c}|${s}|${cr}`

export function buildIndex(rows: Pick<ScoreRow, 'judge_id' | 'candidate_id' | 'segment' | 'criterion' | 'score'>[]): ScoreIndex {
  const m: ScoreIndex = new Map()
  for (const r of rows) m.set(key(r.judge_id, r.candidate_id, r.segment, r.criterion), Number(r.score))
  return m
}

export function getCriterion(idx: ScoreIndex, j: string, c: string, s: SegmentId, cr: string): number | undefined {
  return idx.get(key(j, c, s, cr))
}

export const mean = (xs: number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

/** One judge's segment score on a 0–100 scale; null until every criterion is entered. */
export function judgeSegmentScore(idx: ScoreIndex, j: string, c: string, seg: SegmentId): number | null {
  const crit = SEGMENTS[seg].criteria
  let sum = 0
  for (const cr of crit) {
    const v = idx.get(key(j, c, seg, cr.id))
    if (v === undefined) return null
    sum += v
  }
  return (sum / crit.length) * 10
}

/** Average of all judges' complete segment scores for a candidate. */
export function candidateSegmentAvg(idx: ScoreIndex, judges: Judge[], c: string, seg: SegmentId): number | null {
  const vals: number[] = []
  for (const j of judges) {
    const v = judgeSegmentScore(idx, j.id, c, seg)
    if (v !== null) vals.push(v)
  }
  return mean(vals)
}

type WeightMap = Partial<Record<SegmentId, number>>

/** One judge's weighted total (0–100) across the segments in `weights`; null if any is incomplete. */
export function judgeWeightedTotal(idx: ScoreIndex, j: string, c: string, weights: WeightMap): number | null {
  let total = 0
  let wsum = 0
  for (const [seg, w] of Object.entries(weights) as [SegmentId, number][]) {
    const v = judgeSegmentScore(idx, j, c, seg)
    if (v === null) return null
    total += (v * w) / 100
    wsum += w
  }
  return wsum === 0 ? null : total
}

function cmpNum(a: number | null, b: number | null, dir: 'desc' | 'asc'): number {
  const x = a ?? (dir === 'desc' ? -Infinity : Infinity)
  const y = b ?? (dir === 'desc' ? -Infinity : Infinity)
  if (x === y || Math.abs(x - y) < EPS) return 0
  return Math.sign(dir === 'desc' ? y - x : x - y)
}

/** Average of each judge's rank (1 = best) of the candidates in `group`, using `scoreOf`. */
function averageRanks(
  judges: Judge[],
  group: Candidate[],
  scoreOf: (judgeId: string, candId: string) => number | null,
): Map<string, number | null> {
  const ranks = new Map<string, number[]>()
  for (const c of group) ranks.set(c.id, [])
  for (const j of judges) {
    const scored = group.map((c) => ({ id: c.id, s: scoreOf(j.id, c.id) }))
    if (scored.some((x) => x.s === null)) continue // judge hasn't finished this group
    for (const x of scored) {
      const better = scored.filter((y) => (y.s as number) > (x.s as number) + EPS).length
      ranks.get(x.id)!.push(better + 1)
    }
  }
  const out = new Map<string, number | null>()
  for (const [id, rs] of ranks) out.set(id, mean(rs))
  return out
}

function flagTies<T>(rows: T[], cmp: (a: T, b: T) => number): boolean[] {
  return rows.map((_, i) => (i > 0 && cmp(rows[i - 1], rows[i]) === 0) || (i < rows.length - 1 && cmp(rows[i], rows[i + 1]) === 0))
}

// ---------------------------------------------------------------- Round 1
export interface Round1Row {
  cand: Candidate
  production: number | null
  casual: number | null
  formal: number | null
  total: number | null
  avgRank: number | null
  judgesComplete: number
  rank: number
  tied: boolean
  advancing: boolean
}

/** Rulebook §7.4(2),(4): total desc → Formal desc → Casual desc → avg judge rank asc. */
export function rankRound1(idx: ScoreIndex, judges: Judge[], group: Candidate[]): Round1Row[] {
  const avgRank = averageRanks(judges, group, (j, c) => judgeWeightedTotal(idx, j, c, R1_WEIGHTS))
  const rows = group.map((cand) => {
    const totals = judges.map((j) => judgeWeightedTotal(idx, j.id, cand.id, R1_WEIGHTS)).filter((x): x is number => x !== null)
    return {
      cand,
      production: candidateSegmentAvg(idx, judges, cand.id, 'production'),
      casual: candidateSegmentAvg(idx, judges, cand.id, 'casual'),
      formal: candidateSegmentAvg(idx, judges, cand.id, 'formal'),
      total: mean(totals),
      avgRank: avgRank.get(cand.id) ?? null,
      judgesComplete: totals.length,
      rank: 0,
      tied: false,
      advancing: false,
    } as Round1Row
  })
  const cmp = (a: Round1Row, b: Round1Row) =>
    cmpNum(a.total, b.total, 'desc') ||
    cmpNum(a.formal, b.formal, 'desc') ||
    cmpNum(a.casual, b.casual, 'desc') ||
    cmpNum(a.avgRank, b.avgRank, 'asc') ||
    a.cand.number - b.cand.number
  const strictCmp = (a: Round1Row, b: Round1Row) =>
    cmpNum(a.total, b.total, 'desc') || cmpNum(a.formal, b.formal, 'desc') || cmpNum(a.casual, b.casual, 'desc') || cmpNum(a.avgRank, b.avgRank, 'asc')
  rows.sort(cmp)
  const ties = flagTies(rows, strictCmp)
  rows.forEach((r, i) => {
    r.rank = i + 1
    r.tied = ties[i] && r.total !== null
    r.advancing = r.total !== null && i < ADVANCE_PER_CATEGORY
  })
  return rows
}

/** "If a category has three or fewer candidates, all of them advance." */
export function suggestedFinalists(idx: ScoreIndex, judges: Judge[], cands: Candidate[]): string[] {
  const ids: string[] = []
  for (const g of ['Mr', 'Ms'] as Gender[]) {
    const group = cands.filter((c) => c.gender === g)
    if (group.length <= ADVANCE_PER_CATEGORY) ids.push(...group.map((c) => c.id))
    else ids.push(...rankRound1(idx, judges, group).slice(0, ADVANCE_PER_CATEGORY).map((r) => r.cand.id))
  }
  return ids
}

// ---------------------------------------------------------------- Round 2
export interface Round2Row {
  cand: Candidate
  qa: number | null
  posture: number | null
  total: number | null
  avgRank: number | null
  r1Total: number | null
  judgesComplete: number
  rank: number
  tied: boolean
  title: string | null
}

/** Rulebook §7.4(3),(5): Q&A 90% + Posture 10%; ties → avg judge rank in Q&A → Round 1 total. Round 1 is NOT carried over. */
export function rankRound2(
  idx: ScoreIndex,
  judges: Judge[],
  group: Candidate[],
  r1Totals: Map<string, number | null>,
  titles: string[],
): Round2Row[] {
  const avgRank = averageRanks(judges, group, (j, c) => judgeSegmentScore(idx, j, c, 'qa'))
  const rows = group.map((cand) => {
    const totals = judges.map((j) => judgeWeightedTotal(idx, j.id, cand.id, R2_WEIGHTS)).filter((x): x is number => x !== null)
    return {
      cand,
      qa: candidateSegmentAvg(idx, judges, cand.id, 'qa'),
      posture: candidateSegmentAvg(idx, judges, cand.id, 'posture'),
      total: mean(totals),
      avgRank: avgRank.get(cand.id) ?? null,
      r1Total: r1Totals.get(cand.id) ?? null,
      judgesComplete: totals.length,
      rank: 0,
      tied: false,
      title: null,
    } as Round2Row
  })
  const strictCmp = (a: Round2Row, b: Round2Row) =>
    cmpNum(a.total, b.total, 'desc') || cmpNum(a.avgRank, b.avgRank, 'asc') || cmpNum(a.r1Total, b.r1Total, 'desc')
  rows.sort((a, b) => strictCmp(a, b) || a.cand.number - b.cand.number)
  const ties = flagTies(rows, strictCmp)
  rows.forEach((r, i) => {
    r.rank = i + 1
    r.tied = ties[i] && r.total !== null
    r.title = r.total !== null ? titles[i] ?? null : null
  })
  return rows
}

// ---------------------------------------------------------------- Segment awards
export interface SegmentRow {
  cand: Candidate
  score: number | null
  perJudge: Record<string, number | null>
  rank: number
  tied: boolean
}

export function rankSegment(idx: ScoreIndex, judges: Judge[], group: Candidate[], seg: SegmentId): SegmentRow[] {
  const rows = group.map((cand) => {
    const perJudge: Record<string, number | null> = {}
    for (const j of judges) perJudge[j.id] = judgeSegmentScore(idx, j.id, cand.id, seg)
    return { cand, score: candidateSegmentAvg(idx, judges, cand.id, seg), perJudge, rank: 0, tied: false } as SegmentRow
  })
  const strict = (a: SegmentRow, b: SegmentRow) => cmpNum(a.score, b.score, 'desc')
  rows.sort((a, b) => strict(a, b) || a.cand.number - b.cand.number)
  const ties = flagTies(rows, strict)
  rows.forEach((r, i) => {
    r.rank = i + 1
    r.tied = ties[i] && r.score !== null
  })
  return rows
}

// ---------------------------------------------------------------- Progress
export function roundScope(round: RoundId, cands: Candidate[]): Candidate[] {
  return round === 'round2' ? cands.filter((c) => c.is_finalist) : cands
}

/** How many criterion scores a judge has entered vs. needs for a round. */
export function judgeProgress(idx: ScoreIndex, judgeId: string, round: RoundId, cands: Candidate[]): { have: number; need: number } {
  const scope = roundScope(round, cands)
  let have = 0
  for (const c of scope)
    for (const seg of ROUNDS[round].segments)
      for (const cr of SEGMENTS[seg].criteria) if (idx.has(key(judgeId, c.id, seg, cr.id))) have++
  return { have, need: scope.length * criteriaCount(round) }
}

export const fmt = (n: number | null | undefined, digits = 2): string => (n === null || n === undefined ? '—' : n.toFixed(digits))
