# Limina Studio — project context

## What this is

A desktop app for breathwork facilitators. It has four workspaces:

- **Library**: index music folders, match tracks to Music for Breathwork (MFB), tag, set cue points
- **Playlists** and **Sessions**: MFB playlists, session templates, recorded sessions
- **Mix Mode**: multitrack editor for sets of about 3 hours, exported as one audio file
- **Session Mode**: play a live session from a queue, with automatic crossfades

It began as two apps, BreathworkMix and Limina Library, now under one shell. The package is
still called `limina-mix`, which is also the name of the user data folder: don't rename it.

## Commands

- `npm run dev`: run the app. Changes in `src/main` or `src/preload` need a restart.
- `npm run typecheck`: builds don't check types, so run this.
- `npm test`: Vitest. Tests sit beside the code as `*.test.ts` and have no DOM, so put logic
  worth testing in `lib/`, not in components.

CI runs both on every pull request, on pushes to `main`, and before a release is built.

## Stack

Electron, electron-vite, React 18, TypeScript, Zustand, Tailwind (dark theme only), and a
bundled ffmpeg (`ffmpeg-static`). Audio is plain Web Audio and `<audio>` elements, and
waveforms are drawn on canvas. There is no Tone.js or WaveSurfer.

## Layout

```
src/main/            Electron main process: windows, menu, local audio server
  ipc/               one file of handlers per area
  ffmpeg.ts          every ffmpeg call goes through here
  exportFilter.ts    builds the export's ffmpeg filter from clips
  mfbClient.ts       Music for Breathwork API and sign-in token
  decodeCache.ts     cached results of decoding whole files
src/preload/         window.electronAPI; its types are in index.d.ts
src/shared/          used by both processes: types.ts, mixGain.ts
src/renderer/src/
  Root.tsx           picks the workspace on screen
  uiStore.ts         which workspace, and what to open in it
  ui/                shared interface pieces: Dialog, CloseButton, GuidedTour, format.ts
  collections/       parts of the Playlists and Sessions screens
  library/           Library and Session Mode
  mix/               Mix Mode
```

`library/` and `mix/` each have `components/`, `hooks/`, `lib/` and `store/`.
Leaving a workspace unmounts it. Anything that must outlive that goes in a store or in a
module outside React, such as `library/lib/libraryJobs.ts`.

## Data

The types are the reference; don't copy them here.

- `src/shared/types.ts`: `LibraryFile`, `Catalogue` and the MFB types
- `src/renderer/src/mix/types/index.ts`: `Session`, `Track`, `Clip`

Mixes are saved as `.limina` files (JSON) that point at the original audio. Copying audio
into the project folder is opt-in ("Collect"). Saves are atomic and keep rolling backups.

If a saved field changes meaning, bump the version and repair old files when they are read.

## Talking to the main process

Everything goes through `window.electronAPI`. To add a call, edit three places: the handler
in `src/main/ipc/`, `src/preload/index.ts` and `src/preload/index.d.ts`.

File menu actions are in two places, the native menu (`src/main/index.ts`) and the dropdown
in Mix's `TransportBar`. Add new ones to both.

## Audio rules

1. Mix Mode has one `AudioContext`, owned by `mix/audio/audioEngine.ts`.
2. Fades, automation, mute and solo are worked out only in `src/shared/mixGain.ts`, so
   playback, the drawings and exports agree. Crossfades are equal-power.
3. Never decode whole files in the renderer. The main process does it, through `decodeCache.ts`.
4. Session Mode plays through `library/lib/mixEngine.ts`, a separate engine.
5. A file may be an online-only cloud placeholder that reads as empty or as length 0. Never
   save over good data with what such a read returned.

## Timeline rules

1. Zoom is pixels per second. A clip starts at `startTime * zoom`, and its width is
   `(duration - trimStart - trimEnd) * zoom`.
2. Where two clips on a track overlap, the overlap is the crossfade.
3. The shortest clip after trimming is 1 second.
4. Clips snap to other clips, the playhead and the grid.

## Interface rules

- Colours come from `tailwind.config.js` (`surface-*`, `accent`). Avoid new hex values.
- Use Tailwind classes. Inline styles are only for values worked out at run time, such as
  widths and positions, and for `WebkitAppRegion`.
- Show lengths, positions and sizes with `ui/format.ts`.
- Build modals from `Dialog` or `ConfirmDialog` in `ui/Dialog.tsx`.
- Every control has a hover state and a label or title.
- Don't put a › separator between the home button and the workspace switcher in Mix.

## Code rules

- No `any`: use `unknown` and narrow it. Type every function.
- Components draw. Logic goes in hooks, stores and `lib/`.
- Never turn on `nodeIntegration`.
- Before writing a helper, check the decisions log below for the shared version.

## Release checklist

1. Rename the "Unreleased" section of `CHANGELOG.md` to `## vX.Y.Z`, or add that section, with
   a bullet for every change. It becomes the GitHub release text and the What's New screen.
2. Set the version in `package.json` and `package-lock.json`.
3. Commit, tag `vX.Y.Z`, and push the commit and the tag.
4. The release workflow checks, signs, notarizes and publishes, then rebuilds
   getliminastudio.com. Signing is covered in `SIGNING.md`.

Known work that hasn't been done is in `backlog.md`.

## Known Issues & Decisions Log

(Claude Code: append to this section when you make an architectural
decision or hit a limitation)

- [Phase 1] Decision: using ffmpeg-static over system ffmpeg for portability
- [2026-12-22] Decision: fades, volume automation and mute/solo rules live only in
  `src/shared/mixGain.ts`; playback, drawings and `src/main/exportFilter.ts` all use it.
  `exportFilter.test.ts` renders through real ffmpeg to check exports match playback.
- [2026-12-22] Decision: the catalogue is version 0.2.0. Fade curves run -1 to 1 with
  default 0; `readCurve` repairs older catalogues once. Bump the version when a saved
  field changes meaning.
- [2026-12-22] Master volume is for listening only and is not applied to exports.
- [2026-12-22] Decision: library matching, sync and scans run from
  `library/lib/libraryJobs.ts`, outside React, once per launch or sign-in. Don't start
  them from a component: the Library unmounts on every workspace switch.
- [2026-12-22] Decision: whole-file decodes for measuring audio go through `cached` in
  `src/main/decodeCache.ts` (3 at a time, stored on disk). Waveform detail comes from
  `mix/lib/peakCount.ts` only, so every screen shares the same cached peaks.
- [2026-12-23] Decision: one shared version of each of these; don't write another.
  ffmpeg: `src/main/ffmpeg.ts`. Music for Breathwork API and token: `src/main/mfbClient.ts`.
  Linking a file to a track: `matchPatch` in `library/lib/mfbMatch.ts`. Adding a clip:
  `addFileToTrack` / `finishAddingClip` in `mix/lib/addClip.ts`. Waveforms: `mix/lib/waveforms.ts`.
- [2026-12-23] Decision: large screens are split by job, not by size. Session Mode is in
  `library/components/session/`, the file list in `library/components/files/`, the track
  panel in `library/components/track/`, Playlists and Sessions in `collections/`. Logic goes
  to the `hooks/` or `lib/` folder beside it. The file list's columns are one table,
  `library/lib/fileColumns.ts`; add a column there and a case in `FileRow`'s `Cell`.
- [2026-12-23] Decision: every modal uses `ui/Dialog.tsx`, which traps focus and closes on
  Escape. Workspace shortcuts must check `isDialogOpen()` so keys don't act behind a dialog.
- [2026-12-26] Decision: a free account can open only the tracks in its own playlists and ones
  it added. `mfbTrack` in `src/main/mfbClient.ts` turns the service's 403 into `PRO_REQUIRED`;
  check it with `isProRequired` and show `PRO_LIBRARY_MESSAGE` (`src/renderer/src/proRequired.ts`).
  The app can't tell a free account from a real non-match, so don't guess in matching results.
