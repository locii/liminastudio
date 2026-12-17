# Playlist Curator — v1 design

Draft, December 2026. Status: milestone 1 (engine) built in `src/renderer/src/library/lib/curator/`; no UI yet.

## Summary

A curator in Collections that drafts a set from the facilitator's **own library**
along a chosen journey arc. The facilitator picks an arc and a length, the
curator fills it, and they shape the result by locking, swapping and
regenerating. The output is an ordinary Collections template: it plays in
Session Mode and opens in Mix with each phase as a segment marker.

It's a planning version of what Session Mode's tag generators already do live,
and reuses their scoring, data and output paths. v1 needs no main-process or IPC
changes.

## Where it sits next to Music for Breathwork

- **v1 draws only on the local library.** It never generates from the MFB
  catalogue, so it doesn't compete with MFB's curated playlists, which stay the
  subscription's core offering.
- **Quality follows MFB matching.** Arc fit depends on audio features, which come
  mainly from MFB matches. Matched libraries get noticeably better drafts.
- **Weak spots point to MFB (v1.1).** Where a phase has too few good candidates,
  the curator says so, and later suggests MFB tracks that fit: subscribers add
  them, everyone else sees buy links.
- **Arcs can be MFB content (later).** Arc templates can be served from MFB the
  same way Session Mode presets already are (`/session-presets`).

## Goals

1. Get from "I need a 3-hour set" to a credible, playable draft in under a minute.
2. Leave the facilitator in control: every pick can be locked, swapped or removed,
   and the curator works around their choices.
3. Show why each track was picked, so the draft can be trusted.
4. Output into flows that already exist (Collections, Session Mode, Mix), not a
   new silo.

## Non-goals for v1

- Generating from the MFB catalogue, or MFB gap suggestions (v1.1).
- Drawing custom arc curves freehand. v1 edits phases: durations, targets and tags.
- Harmonic or key-based transitions. There's no key data.
- Any new upload of audio for analysis. ReccoBeats estimation stays as it is,
  and still needs the disclosure noted in `backlog.md`.

## Data it can rely on

From the current catalogue (one real library, 2,122 tracks):

| Signal | Coverage | Use |
|---|---|---|
| `audioFeatures` (affective/activation intensity, tension, spaciousness, tempo…) | 1,463 (69%); 710 of those estimated | Primary fit to the arc |
| `breathworkPhase` (MFB "Hour" tag) | 754 (36%) | Bonus when it matches the phase |
| `tags` (Atmospheric, Emotional, Slow Drums…) | Most tracks | Per-phase include/exclude filters |
| `rating` | User-set | Small bonus |
| Recorded sessions (`MixSession.played`) | 10 sessions | Avoid recent repeats |
| `duration`, cue points, `mixFadeMs` | All | Timing and crossfade overlap |

Arc metrics are the four the feel EQ and energy arc lane already use:
`affective_intensity`, `activation_intensity`, `tension`, `spaciousness`.

## User flow

1. **Collections → New curated set.** Choose a template, such as "Holotropic 3h",
   "2h" or "90-minute", and a total length. Optionally limit the pool by tags or
   watched folders.
2. **Generate.** A draft appears grouped by phase. Above it, the target arc and
   the draft's actual arc are drawn together.
3. **Shape it.**
   - Lock a track to keep it on every regenerate.
   - Swap a track: choose from its next five candidates, best first.
   - Remove a track, optionally with "never in this phase".
   - Regenerate one phase, or the whole set (unlocked tracks only).
   - Drag a library track into a phase. It's locked.
   - Adjust a phase's length, targets or tags, then regenerate.
4. **Use it.**
   - **Save to Collections**: a template, playable in Session Mode.
   - **Open in Mix**: runs `buildTwoTrackMix` with one segment span per phase.
   - **Preview**: plays from any track in the Library player.

## Arc model

```ts
type ArcMetric = 'affective_intensity' | 'activation_intensity' | 'tension' | 'spaciousness'

interface CuratorPhase {
  id: string
  name: string                                    // "Opening", "Build", "Peak", "Heart", "Landing"
  share: number                                   // fraction of total length (phases sum to 1)
  start: Partial<Record<ArcMetric, number>>       // 0–1 targets at phase start
  end: Partial<Record<ArcMetric, number>>         // 0–1 targets at phase end (linear ramp)
  preferPhase?: BreathworkPhase[]                 // matching MFB hour tags score a bonus
  includeTags?: string[]                          // limit candidates (any-match)
  excludeTags?: string[]                          // e.g. "Voice" in Landing
  maxTempo?: number                               // optional bpm ceiling
}

interface CuratorArc {
  id: string
  name: string
  defaultMinutes: number
  phases: CuratorPhase[]
}
```

Phases use shares rather than minutes, so one template stretches from 2h to 3h20.
A metric left out of a phase isn't scored there.

**Built-in templates** live as data in `curator/templates.ts`. Example,
"Holotropic 3h":

| Phase | Share | Activation | Affective | Tension | Spaciousness | Prefers |
|---|---|---|---|---|---|---|
| Opening | 0.12 | 0.35 → 0.55 | — | — | — | call-to-adventure, jumpstart |
| Build | 0.23 | 0.55 → 0.80 | 0.5 → 0.6 | 0.4 → 0.6 | — | first-hour |
| Peak | 0.20 | 0.80 → 0.85 | 0.7 | 0.7 → 0.8 | — | breakthrough-tension, breakthrough |
| Heart | 0.25 | 0.50 → 0.35 | 0.8 → 0.7 | 0.4 → 0.2 | — | second-hour, breakthrough-release |
| Landing | 0.20 | 0.25 → 0.10 | 0.5 → 0.3 | — | 0.6 → 0.8 | third-hour-transition, third-hour |

These numbers are placeholders. You (or MFB) should tune them by ear against
real sets. The energy arc lane in Mix shows what existing good sets actually
look like, which is a good starting point.

## Generation algorithm

`generatePlan` is a pure function. It gets files, history, locks and a seed as
input and never reads the store, so it can be tested.

```ts
interface GenerateInput {
  arc: CuratorArc
  totalSec: number
  pool: LibraryFile[]              // already filtered by global tags/folders, playable only
  locks: { fileId: string; phaseId: string; index: number }[]
  bans: { fileId: string; phaseId?: string }[]
  recentFileIds: Map<string, number>  // fileId → sessions ago (1 = last session)
  fadeSec: number                  // from mixFadeMs; consecutive tracks overlap by this
  seed: number
  onlyPhaseId?: string             // regenerate one phase; keep the rest
}

interface PlannedTrack {
  fileId: string
  phaseId: string
  startSec: number                 // on the set's timeline, after overlaps
  locked: boolean
  fit: number                      // 0–1
  reasons: string[]                // ["activation 0.71 vs 0.70", "Second Hour tag", "not played in last 3 sessions"]
  noFeatures: boolean
}

interface CuratorPlan {
  tracks: PlannedTrack[]
  phaseReports: { phaseId: string; candidates: number; meanFit: number; thin: boolean }[]
  totalSec: number
}
```

**Fill (greedy and seeded):**

1. Turn phase shares into time windows across `totalSec`.
2. Place locked tracks first. Unlocked runs become gaps to fill between them.
3. For each gap, walk forward in time. At each slot:
   - The target is the phase's start→end ramp, read at the candidate's midpoint
     on the timeline.
   - Score every eligible candidate (below), then pick randomly from the top 5
     using the seeded RNG. Like `pickSteered` this is steered but varied, and the
     same seed always gives the same draft.
   - Advance by `duration − fadeSec` (using cue points when the file has them).
4. **Closing a phase:** when the time left in a phase is shorter than a typical
   track, prefer the candidate whose end lands closest to the boundary. The
   tolerance is ±90s per phase, and the set stays within ±2 minutes of its total.
5. Report each phase: candidate count, mean fit, and `thin` when fewer than eight
   candidates sit within 0.2 of every mid-phase target. (A mean-fit cut-off
   doesn't work for this: even random features average about 0.66.)

**Score** (pure, in `curator/score.ts`):

```
score = 0.55·featureFit + 0.15·phaseTagBonus + 0.10·continuity
      + 0.10·freshness + 0.05·rating + 0.05·durationFit
```

- **featureFit**: weighted closeness to the target over the metrics the phase
  defines: `1 − |value − target|`, averaged. It deliberately isn't the feel EQ's
  minimum: over an arc, one slightly-off metric shouldn't sink a track.
- **phaseTagBonus**: 1 when `breathworkPhase` is in `preferPhase`, else 0.
- **continuity**: penalises steps between neighbouring tracks of more than 0.25
  in activation or 15 bpm in tempo.
- **freshness**: 0 if played last session, rising to 1 at four or more sessions
  ago.
- **Hard rules:**
  - no song twice in a set: files sharing an MFB track id (library duplicates)
    or a base title (versions and remixes) count as the same song
  - no artist twice within three tracks, with collaboration credits split into
    individual artists (relaxed only when nothing else is left)
  - no track under 90s in an open slot (a locked track can be any length)
  - honour bans, `excludeTags` and `maxTempo`
- **Tracks without features** can only fill a slot through a matching phase tag
  or an `includeTags` hit. They get a neutral featureFit of 0.5 and are marked
  "no data" in the UI.

Greedy is enough for v1, since a facilitator reviews every result. If drafts
feel locally good but globally lumpy, a small beam search (width about 8) over
each gap is the upgrade path.

## Output and persistence

- **Saving creates a `SavedMix`** whose `queue` holds fixed `track` items. It
  carries two new optional fields, `curatorArc?: CuratorArc` and
  `curatorSeed?: number`, so it can be reopened in the curator. `savedMixes` is
  loosely typed in the catalogue, so this is additive and backward compatible.
  Older builds simply ignore the fields.
- **Open in Mix**: `buildTwoTrackMix(items, phases.map(p => ({ name: p.name, count })))`
  adds phase markers to Mix's segment lane.
- **Draft state** lives in its own small store (`curatorStore`). Nothing reaches
  the catalogue until Save, so experimenting can't trigger catalogue writes.

## Interface

A new Collections view (`CollSel` kind `'curator'`, `CollectionsView` `'curator'`):

```
┌ Holotropic 3h ▾   Length [3:00]   Pool: All tracks ▾      [Regenerate] [Save] [Open in Mix] ┐
│ ┌ Opening ┬──── Build ────┬─── Peak ───┬───── Heart ─────┬── Landing ──┐  ← phase blocks,  │
│ │  target ─── actual ~~~  (affective/activation toggle)                 │    drag edges      │
│ └────────┴───────────────┴────────────┴─────────────────┴─────────────┘    to resize        │
│ OPENING · 21m · 12 candidates                                    [↻ phase] [Edit phase]   │
│  🔒 0:00  Track title — Artist        6:12   ●●●○ 0.82  activation 0.41 · Call to Adv…  ⇄ ✕ │
│     6:02  Track title — Artist        5:40   ●●●○ 0.77  …                               ⇄ ✕ │
│ PEAK · 36m · ⚠ thin: 5 tracks fit well                                                    │
```

- Rows reuse the Library's thumbnail and duration styles, and are keyboard
  operable from the start (see the backlog accessibility item).
- **⇄** opens a popover with the next five candidates for that slot, each with
  its fit and reasons.
- The arc preview reuses the energy arc lane's blending, computed from the plan
  rather than Mix clips.
- Text is at least 11px.

## Code layout

```
src/renderer/src/library/lib/curator/
  types.ts          CuratorArc, CuratorPhase, GenerateInput, CuratorPlan
  templates.ts      built-in arcs (data only)
  score.ts          featureFit, continuity, freshness… (pure)
  generate.ts       generatePlan(input) (pure, seeded RNG)
  history.ts        recentFileIds from libraryStore.mixSessions
src/renderer/src/library/store/curatorStore.ts   draft arc, plan, seed, locks, bans
src/renderer/src/library/components/Curator/
  CuratorView.tsx   header + layout
  ArcEditor.tsx     phase blocks, phase edit popover
  ArcPreview.tsx    target vs actual curve
  PlanList.tsx      grouped rows, lock/swap/remove
src/renderer/src/PlaylistsSurface.tsx   sidebar entry + view switch (small change)
src/renderer/src/uiStore.ts             'curator' CollectionsView
```

Logic stays in `lib/` and the store, not in components, as CLAUDE.md asks.

## Milestones

1. **Engine.**
   - Types, templates, `score.ts` and `generate.ts`.
   - Add Vitest (already a backlog item). Tests cover: determinism per seed,
     lengths within tolerance, locks respected, no repeats or artist clumps, and
     thin-phase reporting.
   - Try it on this library from a dev-only console hook before any UI.
2. **Usable v1.**
   - The Curator view: template, length, pool, Generate, and a grouped list with
     fit and reasons.
   - Save to Collections, Open in Mix, preview.
3. **Shaping.**
   - Lock, swap with alternatives, remove and ban, regenerate one phase,
     drag-in from the Library.
   - Arc preview and thin-phase warnings.
   - Editing phase length, targets and tags.
4. **v1.1, with MFB.**
   - Thin phases suggest MFB tracks that fit the target. This needs an MFB API
     endpoint that searches by audio features, which doesn't exist today.
   - Arc templates served from MFB.
   - Optionally, "estimate features for this set's unmatched tracks", once the
     ReccoBeats disclosure is in place.

## Success measures

- A 3h draft generates in under 1s on a 2k-track library.
- Most curated sets are saved after editing fewer than about 30% of tracks.
  Count this locally: the share of tracks still unlocked and unswapped when saved.
- The curated sets' arcs in Mix look like the facilitator's hand-built ones.

## Open questions

1. **Output type.** Is a Collections template (`SavedMix`) the right home, or do
   curated sets deserve their own "Playlist" kind in Collections? A template is
   the cheaper choice and already works with Session Mode and Mix.
2. **Fixed or live phases.** Should a phase be able to stay a live tag generator
   (fresh picks every session) instead of fixed tracks? The queue model supports
   both. v1 says fixed.
3. **Who tunes the templates.** You, MFB, or both, and is "MFB arcs" worth making
   a subscriber perk?
4. **Recency window.** Should recently exported Mix sessions count as "recently
   played", or only recorded Session Mode sessions?
5. **Gating.** Free for everyone in v1? Quality already rewards MFB matching, so
   a hard gate may not be needed.
