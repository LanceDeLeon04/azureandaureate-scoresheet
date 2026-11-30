// Sanity tests for the tabulation logic. Run: npm test
import assert from 'node:assert/strict'
import { SEGMENTS, TITLES, type SegmentId } from '../src/lib/config'
import { buildIndex, judgeSegmentScore, rankRound1, rankRound2, suggestedFinalists } from '../src/lib/scoring'
import type { Candidate, Judge } from '../src/lib/types'

const judges: Judge[] = ['J1', 'J2', 'J3'].map((n) => ({ id: n, name: n, access_key: n, is_active: true, created_at: '' }))
const mk = (id: string, number: number, gender: 'Mr' | 'Ms'): Candidate => ({ id, number, name: id, gender, program: null, year_level: null, is_finalist: false })
const cands = [mk('m1', 1, 'Mr'), mk('m2', 2, 'Mr'), mk('m3', 3, 'Mr'), mk('m4', 4, 'Mr'), mk('m5', 5, 'Mr'), mk('w1', 6, 'Ms'), mk('w2', 7, 'Ms')]

type Row = { judge_id: string; candidate_id: string; segment: SegmentId; criterion: string; score: number }
const rows: Row[] = []
function put(j: string, c: string, seg: SegmentId, val: number) {
  for (const cr of SEGMENTS[seg].criteria) rows.push({ judge_id: j, candidate_id: c, segment: seg, criterion: cr.id, score: val })
}

// Segment score = mean(criteria) * 10
put('J1', 'm1', 'production', 8)
assert.equal(judgeSegmentScore(buildIndex(rows), 'J1', 'm1', 'production'), 80)

// Mr candidates: m1 > m2 > m3 > m4 > m5 on every segment for every judge
const base: Record<string, number> = { m1: 9, m2: 8, m3: 7, m4: 6, m5: 5, w1: 7, w2: 8 }
rows.length = 0
for (const j of judges) for (const c of cands) for (const s of ['production', 'casual', 'formal'] as SegmentId[]) put(j.id, c.id, s, base[c.id])
let idx = buildIndex(rows)
const mr = cands.filter((c) => c.gender === 'Mr')
const r1 = rankRound1(idx, judges, mr)
assert.deepEqual(r1.map((r) => r.cand.id), ['m1', 'm2', 'm3', 'm4', 'm5'])
assert.equal(r1[0].total, 90)
assert.deepEqual(r1.map((r) => r.advancing), [true, true, true, false, false])
assert.equal(r1[0].avgRank, 1)

// Advance: top 3 Mr; Ms has only 2 candidates (<=3) so all advance
assert.deepEqual(suggestedFinalists(idx, judges, cands).sort(), ['m1', 'm2', 'm3', 'w1', 'w2'].sort())

// Weighting: 30/30/40. m1: prod 100, casual 0, formal 0 -> 30 ; m2: 0/0/100 -> 40
rows.length = 0
for (const j of judges) {
  put(j.id, 'm1', 'production', 10); put(j.id, 'm1', 'casual', 0); put(j.id, 'm1', 'formal', 0)
  put(j.id, 'm2', 'production', 0); put(j.id, 'm2', 'casual', 0); put(j.id, 'm2', 'formal', 10)
}
idx = buildIndex(rows)
const w = rankRound1(idx, judges, mr.slice(0, 2))
assert.equal(w[0].cand.id, 'm2'); assert.equal(Math.round(w[0].total!), 40); assert.equal(Math.round(w[1].total!), 30)

// Tie-break: equal totals -> higher Formal wins (A: 100/0/ ... compute totals equal)
// A: prod 10, casual 10, formal 0 => 60 ; B: prod 0, casual 0, formal 10 => 40 (not tie). Build real tie:
// A: prod 10, casual 0, formal 5 => 30+0+20=50 ; B: prod 0, casual 0... use formal 10 prod 0 casual 3.333 => 0+10+40=50
rows.length = 0
for (const j of judges) {
  put(j.id, 'm1', 'production', 10); put(j.id, 'm1', 'casual', 0); put(j.id, 'm1', 'formal', 5)
  put(j.id, 'm2', 'production', 0); put(j.id, 'm2', 'casual', 10 / 3); put(j.id, 'm2', 'formal', 10)
}
idx = buildIndex(rows)
const t = rankRound1(idx, judges, mr.slice(0, 2))
assert.ok(Math.abs(t[0].total! - t[1].total!) < 1e-6, 'totals tie')
assert.equal(t[0].cand.id, 'm2', 'higher Business Formal wins the tie')
assert.equal(t[0].tied, false, 'resolved by tie-break, not flagged unresolved')

// Round 2: 90% Q&A + 10% Posture; Round 1 not carried over
rows.length = 0
for (const j of judges) {
  put(j.id, 'm1', 'qa', 6); put(j.id, 'm1', 'posture', 10)  // 54+10 = 64
  put(j.id, 'm2', 'qa', 7); put(j.id, 'm2', 'posture', 0)   // 63+0  = 63
}
idx = buildIndex(rows)
const r2 = rankRound2(idx, judges, mr.slice(0, 2), new Map([['m1', 10], ['m2', 99]]), TITLES.Mr)
assert.equal(r2[0].cand.id, 'm1'); assert.equal(Math.round(r2[0].total!), 64)
assert.equal(r2[0].title, 'Mr. Aurum 2026'); assert.equal(r2[1].title, 'Mr. Aurum First Runner-Up 2026')

// Round 2 tie: equal totals -> avg rank in Q&A, then Round 1 total
rows.length = 0
for (const j of judges) {
  put(j.id, 'm1', 'qa', 5); put(j.id, 'm1', 'posture', 10)  // 45+10 = 55
  put(j.id, 'm2', 'qa', 5.5); put(j.id, 'm2', 'posture', 5.5) // 49.5+5.5=55
}
idx = buildIndex(rows)
const tie2 = rankRound2(idx, judges, mr.slice(0, 2), new Map([['m1', 10], ['m2', 99]]), TITLES.Mr)
assert.equal(tie2[0].cand.id, 'm2', 'better avg Q&A rank wins')

// Incomplete scoring yields no total
rows.length = 0
rows.push({ judge_id: 'J1', candidate_id: 'm1', segment: 'production', criterion: 'execution', score: 9 })
idx = buildIndex(rows)
assert.equal(rankRound1(idx, judges, mr)[0].total, null)

console.log('✓ all scoring tests passed')
