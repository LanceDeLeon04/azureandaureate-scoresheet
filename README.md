# Mr. & Ms. SCS 2026 — Judges' Tabulation System

React + TypeScript + Vite + Supabase. Scoring follows the **AZURE & AUREATE Rulebook** (Sections 5, 7, 8).

## Setup (5 minutes)

1. **Credentials** — copy `.env.example` to `.env` and paste the *same* `VITE_SUPABASE_URL` and
   `VITE_SUPABASE_ANON_KEY` your Princess Mood Checker app uses.
2. **Database** — open the Supabase **SQL Editor**, paste all of `supabase/schema.sql`, and run it once.
   Every object is prefixed `scs_pageant_`, so it will not touch your existing tables.
3. `npm install` → `npm run dev` (or `npm run build` and deploy `dist/`; `vercel.json` handles SPA routing).
4. Sign in as **Admin** with the default passcode `ChangeMe-2026`, then **change it in Settings** straight away.
5. Add the 10 candidates (Candidates tab) → generate a key per judge (Judges & Keys tab) → open Round 1 (Dashboard).

## Photos (candidates & judges)

Admin → **Candidates** (photo field in the form; portrait 4:5) and **Judges & Keys** (click a judge's avatar; square). Pick an image → drag/zoom
(slider, wheel or pinch) to crop → saved as a small JPEG in the database. Judges see candidate portraits on the roster and scoresheet, and their own
photo in the top bar. Photos stay out of the polled snapshots and are fetched once, then only when changed (`photo_ver`).
**Existing installs:** re-run `supabase/schema.sql` — it is idempotent and adds the new columns/functions without touching your data.

## Access

| Role  | Sign-in | Can do |
|-------|---------|--------|
| Admin | passcode | Everything: candidates, judge keys, open/close rounds, all scores, rankings, awards, reopen sheets, print |
| Judge | access key `SCS-XXXX-XXXX` | Score only (own sheet). Cannot see other judges' scores, keys or vote tallies |

Security: RLS is on with no policies, so the anon key can't read or write tables. All access is through
`SECURITY DEFINER` functions that check a 12-hour session token issued at sign-in.

## Rubric implemented

- **Round 1 (all 10)**: Production 30% · Business Formal 40% · Casual 30% (in that order)
- **Round 2 (Top 3 Mr. + Top 3 Ms.)**: Q&A 90% · Posture & Elegance 10% — Round 1 scores are **not** carried over
- Criteria per segment are exactly those in §7.3; each criterion is scored 0–10 and **equally weighted**; the segment score = average × 10 (0–100). The rulebook gives no per-criterion weights — change them in `src/lib/scoring.ts` if the committee decides otherwise.
- Mr. and Ms. are ranked separately. If a category has ≤ 3 candidates, all advance.
- Ties — Round 1: Business Formal → Casual → avg of judges' ranks. Round 2: avg of judges' ranks in Q&A → Round 1 total. Unresolved ties are flagged "tie".
- Titles: Mr. Aurum / Miss Aureate 2026 + First / Second Runner-Up.
- Special awards: Production, Business Formal, Casual, Most Eloquent (Q&A) computed per category; Photogenic is a judge-scored tab (pictorial); People's Choice takes a tally entered by the admin; **Faculty Choice** is counted automatically from single-use faculty voting links (below).

Weights live in `src/lib/config.ts` (`R1_WEIGHTS`, `R2_WEIGHTS`) — if the committee/Dean adjusts them (§7.2), edit there.

## Event-day flow

1. Admin opens **Round 1** → judges score Production, Business Formal, Casual (autosaves) → each judge **Submits**.
2. Admin: Round 1 tab → **Advance Top 3 per category** (or tick finalists manually) → open **Round 2**.
3. Judges score Q&A and Posture → Submit. Round 2 tab shows final standings and titles.
4. Use *Print* on any results page. Settings → *Delete all scores* wipes test data before the event.

`npm test` runs the tabulation unit tests (weights, tie-breaks, advancement, Round 2 isolation).

## Look & feel
The UI now follows the SCS Student Council portal: NU Blue / NU Gold palette, Inter body type, the SCS seal,
and the glass login over the Henry Sy Hall artwork (`public/SCSLogo.png`, `public/LogInBG.png`, `public/favicon.png`).
Pageant touches: Cormorant Garamond display type, the gold-framed title banner (`Hero` in `src/components/ui.tsx`),
and gold-numbered candidate cards. All styling lives in `src/styles.css`; scoring logic is untouched.

## Faculty Choice voting links
Admin → **Faculty Choice** tab → type a faculty member's name → **Generate link** (copied automatically). Send that unique link
(`/?faculty=<token>`) to them. They open it (no sign-in), pick **1 Mister + 1 Miss**, confirm and submit. The link is then locked —
a second visit shows "already used", and the server enforces this atomically. The admin sees who has voted and for whom; tallies flow into
Special Awards. Links are never deleted: **Reset** clears a faculty member's vote and status so the same link works again ("Delete all scores" in Settings resets every link's vote and keeps the links). **Existing installs:** re-run `supabase/schema.sql` (idempotent).

## Judge screen extras
- **Photogenic tab:** candidates show as a photo gallery. Tap a photo (or **Enlarge**) to open a full-screen viewer with ← / → to browse, **Zoom in**, and **Score this candidate**. Photos on any scoresheet can also be tapped to enlarge.
- **Rubric panel:** every scoresheet has a collapsible **Rubric** panel on the side (criteria, attire/basis, weight, 0–10 scoring guide). It remembers open/closed per device; on phones it slides over from the right. Edit the wording in `src/lib/config.ts` (`SCORING_GUIDE`, and each criterion's `hint`).

**Candidate numbers** are unique per category, so Mr. 1 and Ms. 1 can both exist (numbers are shown as "Mr. 1" / "Ms. 1" wherever both categories appear together). Existing installs: re-run `supabase/schema.sql` to relax the old global-unique rule.

**Running order:** Admin → Candidates → drag the ⋮⋮ handle to sequence candidates in any order (not tied to the number). The order is used on the judges' lists and gallery, results tables and the faculty voting page. "Reset to number order" restores Mister-then-Miss by number. Existing installs: re-run `supabase/schema.sql` (adds the `sort_order` column and seeds it once).

**Per-part sequence:** in Admin → Candidates, choose *Sequence for* Default / Production / Business Formal / Casual / Q&A / Posture / Photogenic and drag to give that part its own running order (a gold dot marks parts with a custom order; *Use default order* removes it). Judges see each part in its own order. Re-run `supabase/schema.sql` on existing installs.

**Sequence rules (judges follow the admin's sequence):** each part has one running order in which **Mr. and Ms. can be mixed or alternated** (Admin → Candidates → *Sequence for*). Judges see exactly that order for the part, including the prev/next buttons on the scoresheet. **Q&A and Posture have no sequence until the Top 3 per category are determined** (Round 1 → Advance); then only the Top 3 are listed and sequenced. Changing or resetting the finalists clears the Q&A / Posture sequence. Re-run `supabase/schema.sql` on existing installs.
