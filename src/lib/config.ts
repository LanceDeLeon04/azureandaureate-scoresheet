// Rubric configuration — mirrors the Mr. & Ms. SCS 2026 Rulebook (Section 7).
// Criteria inside a segment are equally weighted; each criterion is scored 0–10
// and a segment score is the criteria average scaled to 0–100.

export type Gender = 'Mr' | 'Ms'
export type SegmentId = 'production' | 'casual' | 'formal' | 'qa' | 'posture' | 'photogenic'
export type RoundId = 'round1' | 'round2' | 'photogenic'

export interface Criterion {
  id: string
  label: string
  hint: string
}

export interface SegmentDef {
  id: SegmentId
  label: string
  short: string
  round: RoundId
  attire: string
  criteria: Criterion[]
}

export const SEGMENTS: Record<SegmentId, SegmentDef> = {
  production: {
    id: 'production',
    label: 'Production & Introduction Number',
    short: 'Production',
    round: 'round1',
    attire: 'Nation-themed, dress-code compliant',
    criteria: [
      { id: 'stage_presence', label: 'Stage Presence', hint: 'Command and energy on stage' },
      { id: 'execution', label: 'Execution', hint: 'Accuracy and cleanliness of the performance' },
      { id: 'teamwork', label: 'Teamwork', hint: 'Cohesion with the other candidates' },
      { id: 'creativity', label: 'Creativity', hint: 'Originality and concept' },
    ],
  },
  casual: {
    id: 'casual',
    label: 'Casual Wear',
    short: 'Casual',
    round: 'round1',
    attire: 'Neat, tasteful, campus-dress-code compliant',
    criteria: [
      { id: 'style', label: 'Style', hint: 'Personal style and outfit choice' },
      { id: 'confidence', label: 'Confidence', hint: 'Self-assurance on the runway' },
      { id: 'personality', label: 'Personality', hint: 'Character that comes through' },
      { id: 'stage_presence', label: 'Stage Presence', hint: 'Command of the stage' },
    ],
  },
  formal: {
    id: 'formal',
    label: 'Formal Wear (Business Formal)',
    short: 'Formal',
    round: 'round1',
    attire: 'Business formal that represents the SCS profession (IT, IS, CS)',
    criteria: [
      { id: 'professionalism', label: 'Professionalism', hint: 'Looks like a polished IT / IS / CS professional' },
      { id: 'poise', label: 'Poise', hint: 'Composure and bearing' },
      { id: 'confidence', label: 'Confidence', hint: 'Self-assurance' },
      { id: 'polish_fit', label: 'Polish & Fit of Attire', hint: 'Fit and finish of the business formal outfit' },
      { id: 'overall_impact', label: 'Overall Impact', hint: 'Lasting impression' },
    ],
  },
  qa: {
    id: 'qa',
    label: 'Question & Answer',
    short: 'Q&A',
    round: 'round2',
    attire: 'Business formal attire',
    criteria: [
      { id: 'intelligence', label: 'Intelligence', hint: 'Insight and reasoning' },
      { id: 'content', label: 'Content of the Answer', hint: 'Relevance and substance' },
      { id: 'delivery', label: 'Delivery', hint: 'Clarity, composure, timing' },
      { id: 'communication', label: 'Communication Skills', hint: 'Articulation and engagement' },
    ],
  },
  posture: {
    id: 'posture',
    label: 'Posture & Elegance',
    short: 'Posture',
    round: 'round2',
    attire: 'Business formal attire',
    criteria: [
      { id: 'posture_elegance', label: 'Posture & Elegance', hint: 'Carriage, grace and bearing' },
    ],
  },
  photogenic: {
    id: 'photogenic',
    label: 'Photogenic (Pictorial)',
    short: 'Photogenic',
    round: 'photogenic',
    attire: 'Based on the candidates’ pictorial',
    criteria: [
      { id: 'photogenic', label: 'Photogenic', hint: 'Camera presence in the pictorial' },
    ],
  },
}

export const SEGMENT_ORDER: SegmentId[] = ['production', 'casual', 'formal', 'qa', 'posture', 'photogenic']

export const ROUNDS: Record<RoundId, { label: string; segments: SegmentId[]; settingKey: string }> = {
  round1: { label: 'Round 1 · Preliminary', segments: ['production', 'casual', 'formal'], settingKey: 'round1_open' },
  round2: { label: 'Round 2 · Final', segments: ['qa', 'posture'], settingKey: 'round2_open' },
  photogenic: { label: 'Photogenic', segments: ['photogenic'], settingKey: 'photogenic_open' },
}

// Rulebook §7.2 — suggested weights (percent). Adjust here if the committee changes them.
export const R1_WEIGHTS: Record<'production' | 'casual' | 'formal', number> = {
  production: 30,
  casual: 30,
  formal: 40,
}
export const R2_WEIGHTS: Record<'qa' | 'posture', number> = {
  qa: 90,
  posture: 10,
}

export const ADVANCE_PER_CATEGORY = 3

export const TITLES: Record<Gender, string[]> = {
  Mr: ['Mr. Aurum 2026', 'Mr. Aurum First Runner-Up 2026', 'Mr. Aurum Second Runner-Up 2026'],
  Ms: ['Miss Aureate 2026', 'Miss Aureate First Runner-Up 2026', 'Miss Aureate Second Runner-Up 2026'],
}

export const GENDER_LABEL: Record<Gender, string> = { Mr: 'Mr. SCS candidates', Ms: 'Ms. SCS candidates' }

export const criteriaCount = (round: RoundId): number =>
  ROUNDS[round].segments.reduce((n, s) => n + SEGMENTS[s].criteria.length, 0)
