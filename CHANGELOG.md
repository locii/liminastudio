# Changelog

## Unreleased

- **Matching and playlist sync are now part of Pro** — Matching your files to the Music for Breathwork library, and syncing your playlists into Limina, need Music for Breathwork Pro. The 7-day trial and Pro included with a course both count. If your Pro ends, files still match to tracks in playlists you've already built. Files you've already matched keep their tags and values, and the app tells you when a track needs Pro instead of showing an error code.
- **Import problems are shown** — When a track can't be imported from "Find or add on Music for Breathwork", the window now says why. Before, it said nothing.

## v1.5.0

- **Your work is safer** — Quitting, closing the window, installing an update, or opening another mix now asks about unsaved changes first. If the app closes unexpectedly, your unsaved mix is offered back at the next launch. "Open in Mix" and Import no longer remember the previous mix's file, so ⌘S can't save the new set over the old one, and cancelling "Save first" really does stop.
- **Collect Files and Export as ZIP keep everything** — Sections, the session label and lane heights used to be dropped. Doing either from a playlist now uses the mix you saved, instead of replacing your edits with a fresh one.
- **Exports sound like what you hear** — Volume automation is now included, mono files are no longer about 3 dB quieter, and a track that's both muted and soloed no longer silences the rest. A cancelled or failed export no longer deletes the file it was replacing.
- **Fade curves stay put** — Library fade curves were changing by themselves each time the app opened. That's fixed, and curves stuck at either extreme are reset once to the default. If you'd set some to an extreme on purpose, set them again. Mixes you've already saved aren't changed.
- **Open in Mix is much faster** — About six times faster in our test with ten tracks that had no cue points. Fades for those tracks are measured in a new way, so a few may start or end a little differently.
- **A calmer Library** — Matching, syncing and scans run once per launch or sign-in and carry on while you work elsewhere, instead of starting again on every visit. Matching also paces itself, so it no longer crowds out what you're doing or saves matches without their tags.
- **Better Music for Breathwork matches** — Your own tags survive a new match or a re-index, and applying one no longer replaces real audio features with empty ones. Bandcamp links now appear on new matches; for existing ones, run "Rescan Audio Features". "Find on MFB" in Mix returns results again, and syncing a clip no longer erases its artist.
- **Search by title** — Library search now finds tracks by title as well as file name, artist, album and tags.
- **Smoother Mix editing** — Undoing an added clip takes one press instead of up to three, clicking a clip no longer marks the mix as changed, and zooming no longer re-reads your files. The timeline and Library list redraw less while you work.
- **Keyboard fixes** — Shortcuts no longer act behind an open dialog, where Delete could remove a clip. Every dialog closes with Escape, and ⌘1 works from Home.
- **Less disk space, better backups** — Limina no longer stores hidden copies of audio you've played, and clears out old ones, which had reached over 1 GB on one Mac. Library backups now rotate once a day, so a few quick restarts can't push out the good ones.
- **Smaller fixes** — A track whose file is missing no longer keeps trying to load its waveform. A suggested match's preview stops when you move to another track. The track menu's "Copy file path" is now "Copy file", which is what it does.
- **Under the hood** — A large tidy-up of the code, with automated checks before every release.

## v1.4.4

- **Update prompt shows up everywhere** — When a new version finishes downloading, the "Restart to install" prompt now appears whichever screen you're on. Before, it could be missed if the download finished while you were on Home or Playlists, and clicking the version number didn't bring it back.

## v1.4.3

- **A warmer welcome** — The first screens new users see, the welcome and "Add your music", now share Home's artwork backdrop and frosted-glass style, so first launch looks like the app it leads into.

## v1.4.2

- **Sign-in can't get stuck any more** — If the browser window for signing in to Music for Breathwork is closed or doesn't load, the sign-in screen now offers **Reopen browser** and **Cancel** instead of waiting forever. Closing the sign-in screen also cancels, and a sign-in that's never finished gives up on its own after 3 minutes.
- **Clearer sign-in errors** — If your browser can't be opened at all, you're told straight away, and requests to Music for Breathwork now give up after 30 seconds instead of hanging.

## v1.4.1

- **A simpler way around the app** — The top bar is now Library, Playlists, Mix Mode and Session Mode, each with a dropdown that jumps straight in: a folder or tag, a playlist, a recent mix, or a recent session. Collections is split into Playlists and Sessions (templates and recorded sessions), and Home has a fresh look.
- **Quick jump (⌘K)** — Press ⌘K anywhere to search tracks, playlists, sessions, templates, recent mixes, tags and folders, and jump straight there. ⌘1–4 switch between the four workspaces.
- **Pre-session check** — Before a live session or export, check that every track is really on this Mac and not an online-only cloud placeholder that would play as silence. Online-only files can be downloaded in one click. Find it in Mix's File menu and as "Check files" in Session Mode; Export also warns if anything isn't ready.
- **Loudness matching** — Auto-gain now matches how loud tracks sound (−16 LUFS) instead of their peaks, so a quiet ambient piece and a dense drum track sit at the same level. "Match Loudness of All Clips" (File › Utilities) re-levels an existing mix in one undoable step.
- **Chapters and cue sheets** — Exports can carry chapter markers by section or by track: embedded in MP3s, and optionally saved as a .cue sheet next to the file.
- **Energy arc** — A new lane under the Mix timeline shows the shape of the journey — affective intensity, activating intensity, tension or spaciousness — across the whole set. Toggle it with ARC.
- **Library health** — One place to apply waiting matches, find unlinked tracks, tidy duplicates (keeping the best copy), estimate missing audio features and see which files are actually on this Mac.
- **Smoother playback and editing** — The timeline no longer redraws everything during playback, waveforms only draw what's on screen, and editing a clip while it plays no longer interrupts the rest of the mix. Waveforms are cached, so sessions reopen faster.
- **More dependable** — Fixed a leak where audio conversions could pile up while the app stayed open for days, library edits during a session are saved straight away, and adding a big folder no longer drops tracks.
- **Security** — Hardened the local audio server so only Limina can use it, links from the catalogue only open web pages, and track names are escaped in tracklist PDFs. Electron and the audio-metadata reader are updated.
- **Fixes and polish** — Copy and paste work in text fields; the "Unmatched only" filter turns off again; removing a folder no longer removes similarly-named ones and now asks first; double-clicking a Library track plays it; dialogs close with Escape; export shows durations as h:mm:ss with a Cancel button; clearer text contrast; "What's New" now shows Limina Studio's own notes.
- **Under the hood** — Updated the build tools (electron-builder 26) so signed Mac builds work on the latest macOS.

## v1.3.0

- **Sign in through your browser** — Connecting your Music for Breathwork account no longer asks for your email and password inside Limina Studio. Click "Sign in with Music for Breathwork" and a browser window opens where you approve access on musicforbreathwork.com — the same place you already sign in, with your password manager and any two-step verification you use. Limina Studio never sees your password, and if you're already signed in on the site it's a single click to authorize. You can revoke access at any time from your account settings.
- **"Find or add on Music for Breathwork"** — The catalogue lookup on a track, and the header of its search dialog, now read "Find or add" to make clear you can add a track to the catalogue from here, not just find an existing match.

## v1.2.0

- **Dragging files in from Finder works again** — Dropping audio files onto the timeline, and dropping folders onto the Library or Home, had silently stopped working after the Electron 43 update (the file path was no longer being read). Drag-and-drop from Finder is fully restored across the app.
- **"File missing" now clears itself when the file comes back** — A track flagged as missing — because its file was briefly unreadable or an online-only cloud file that hadn't finished downloading — used to stay marked missing until you restarted or rebuilt it by hand. Limina now re-checks flagged tracks whenever you return to the window and brings the waveform back on its own once the file is readable.
- **Add tracks straight to your session queue** — Right-click one or more tracks in the Library and choose "Add to Session" to append them to the end of the Up Next queue, alongside the existing "Add to Mix".
- **Library search sticks around** — Your search text in the Library is now kept when you switch over to Mix and back, instead of being cleared every time.
- **Select-all and delete work in every text box** — Cmd/Ctrl+A now selects the text in any input or search field, and Backspace/Delete clears it, instead of those keys being intercepted by app shortcuts.
- **Re-read a track's tags from the file** — The clip properties panel has a new "Re-read tags from file" action that pulls artist and album straight from the file on disk, fixing tracks left showing the wrong album. Unlinking a Music for Breathwork match no longer strands that match's album or artwork on the track.
- **Track Listing PDF keeps its colours** — Exported track-listing PDFs now render their shaded headers and rows instead of coming out plain white.
- **Steadier on stray file drops** — Accidentally dropping a file onto an empty part of the window can no longer blank the app until restart.

## v1.1.1

- **Fixed waveforms not coming back after Rebuild or Relink** — When a track's file was empty or offline, rebuilding its waveform or pointing the clip at a good file sometimes did nothing until you restarted the app. The waveform now reappears immediately once a valid file is found, with no restart needed.
- **Broken tracks are now clearly flagged** — A file that can't be read (zero-byte, corrupt, or an offline cloud placeholder) now shows the red "File missing" placeholder with a Locate option, instead of sitting on the timeline as a blank clip with no explanation.

## v1.1.0

- **Your mixes are now self-contained projects** — Saving a mix creates a project folder that keeps the session and its audio together, so a mix stays intact when you move it, back it up, or hand it to someone else. "Save" makes the project folder the first time and updates it after that; "Save As New Project…" makes a fresh copy. "Collect Project Files" gathers every track used into the project so nothing depends on scattered originals. The old loose single-file save has been retired in favour of this safer default.
- **Mixes survive moved or missing files** — If a track's source file has moved or gone offline, its clip no longer breaks the layout or stalls playback. It stays in place as a clearly-marked placeholder, playback simply skips it, and you can point it back at the file with "Locate…" / "Relink File…". When a file is missing from its original spot but present in the project's files folder, Limina reconnects it automatically. Clips that were saved with an unknown length are also healed back to their full duration on load.
- **A tidier File menu** — Exporting to WAV and MP3 is now a single "Export Mix…" that lets you pick the format, and the less-used actions are grouped into "Share" (Collect Files, Export Project as ZIP, Track Listing PDF) and "Utilities" (Rebuild Waveforms, Export Waveform Data) submenus.
- **Sharper waveforms when you zoom in** — Waveforms are now extracted at a higher resolution and drawn per screen pixel, so zooming deep into a clip stays crisp instead of turning blocky and blurry.
- **Rebuild Waveforms reports what actually happened** — Instead of always claiming success, it now tells you how many waveforms were rebuilt, how many had no audio data, and how many failed — so a folder of offline files is obvious at a glance.
- **Finer clip placement** — Dragging a clip on the timeline no longer snaps to a coarse half-second grid. Placement is now as fine as your current zoom allows, so you can line clips up exactly where you want them.
- **Add tracks to a mix straight from the Library** — Select one or more library tracks and use "Add to Mix" to drop them into your current mix, with a quick confirmation of what was added.
- **Mix cues on your clips** — The clip properties panel now shows intro/outro cue points, so you can mark where a track really gets going and where it starts winding down — handy when arranging crossfades.
- **Better Adobe Audition (.sesx) import** — Clip volume envelopes drawn in Audition are now imported as proper volume automation, so a mix brought over from Audition sounds the way it did there.
- **Under the hood** — Updated to Electron 43, and the developer inspector opens automatically in development builds.

## v1.0.4

- **Open the indexing log any time** — The Music for Breathwork indexing log used to be reachable only while indexing was actively running; once it finished, there was no way back in to review what matched. It now lives in your account menu (top-right, when signed in), so you can reopen it whenever you like — with a count of any matches still waiting to be applied.
- **Library keeps itself in sync with your folders** — Limina now rescans your watched folders automatically when it finishes loading and each time you bring the window back into focus. Files you added while the app was closed or in the background show up on their own — no manual rescan needed. It's a cheap diff that only reads genuinely new files, and nothing you or the catalogue curated is touched.
- **Signing in is clearly optional** — The Music for Breathwork sign-in dialog now marks itself "optional" and offers a plain "Skip for now" button, so it's obvious you can go straight to working with your own files without an account.

## v1.0.3

- **Drag from Up Next straight to Now Playing** — You can once again drag a track out of the Up Next queue and drop it onto the Now Playing area to play it immediately. Limina fades to that track and skips ahead, discarding anything queued before it — the same as double-clicking it.
- **Larger sign-in window** — The Music for Breathwork sign-in dialog was cramped against the app window. It's now bigger, with more readable text and roomier fields.

## v1.0.2

- **Returning users no longer see the new-user setup on launch** — Limina Studio opens on Home, but your library and sign-in were only restored once you visited the Library screen. On restart that left Home briefly showing the "sign in / add music" onboarding steps even though a real library and login already existed. The catalogue and session are now loaded up front, so your library and account are recognised immediately on every launch.

## v1.0.1

- **Collections — track details & find-on-disk** — Click any track in a playlist, template, or recorded session to open its details panel. A playlist track that isn't in your library yet opens a panel where you can search your disk and link the local file.
- **Fixed "Show in Library"** — Right-clicking a playlist track and choosing "Show in Library" now reliably switches to the Library and reveals the track, instead of blanking the view.
- **Session Mode** — The tag / Feel-EQ "Add to queue" button now matches the playlist button's style and sits neatly to the right of its row.

## v1.0.0

**Limina Studio 1.0 — your library, session player, and multitrack mixer, unified.**

Limina Mix is now part of **Limina Studio**: one app that takes you from an unorganised folder of audio files all the way to a finished breathwork set. Your existing library and sessions carry over automatically on first launch — nothing to re-scan or re-match.

### One app, four workspaces

- **Library** — Point Limina at your music folders and it scans, organises, and matches your tracks against the Music for Breathwork catalogue, unlocking phase tags, colour coding, and audio features. Drop a folder in, and matching runs in the background.
- **Session Mode** — Run a live, tag-driven set with automatic equal-power crossfades. Steer the mix by tags and feel, skip and reshape on the fly, and record what you play to replay or refine later.
- **Mix Mode** — Everything the standalone Limina Mix did, now under the same roof: arrange tracks on a timeline, set crossfades, and export a single finished audio file.
- **Collections** — Your Music for Breathwork playlists, session templates, recorded sessions, and saved mixes, all in one place.

### Guided onboarding

- New users are eased in step by step: connect a Music for Breathwork account (optional — you can skip it), add a music folder by drag-and-drop, apply catalogue matches, then try Session and Mix Mode.

### Moving over from Limina Mix or Limina Library

- On first launch, Limina Studio automatically imports your existing library from the previous app. Your folders, matches, tags, and recorded sessions come with you.

### Also in this release

- Recorded sessions now live in Collections with full session timelines, tracklist export, and "save as template".
- Collections remembers the last playlist, template, or session you were viewing.
- Plus the accumulated fixes and refinements from the 0.9.x line.

## v0.9.5

- **Windows audio playback fixed** — Clip playback and preview produced no sound on Windows because the internal audio stream URL was built assuming a Unix-style file path, so the drive letter fused onto the server port and backslashes corrupted the path. Windows paths are now normalised correctly. macOS is unaffected.

## v0.9.2

- **Library re-linking improvements** — Clips that couldn't be matched to Limina Library (because files were moved, duplicates removed, or exported as WAV) now auto-link on session load. Matching is extension-agnostic, handles apostrophe stripping, and recognises WAV exports with sample-rate suffixes (e.g. `48000 1`).
- **Re-link from Library** — New right-click option on any clip to manually trigger a Library lookup.

## v0.9.0

- **Clip interaction redesign** — Double-click or click the label pill to open clip properties. Album art thumbnail shown in the clip label when available. Properties no longer open on single click, eliminating accidental panel opens during drag.

## v0.8.5

- **Transport bar height fix** — The bottom transport bar was too short after the v0.8.3 redesign. Height restored to 66px with a larger album art thumbnail.

## v0.8.4

- **Audio playback fix** — Suppressed a spurious console error that appeared when seeking or stopping while a clip was loading. The `AbortError` from interrupting a pending `play()` call is expected behaviour and no longer logged.

## v0.8.3

- **Properties panel redesigned** — Clip properties now open as a right-side drawer that slides in when you click a clip, rather than a fixed strip at the bottom. More vertical space means album art, track info, gain controls, and MFB data all have room to breathe. Drag a clip without it opening; only a deliberate click opens the panel.
- **Library integration** — When a file is added or dragged into Mix, it is automatically looked up against Limina Library's catalogue. If the track has been matched in Library, its MFB title, artist, album art, tags, and breathwork phase are applied to the clip immediately with no extra steps.
- **Find on MFB** — For clips not in Library, the properties panel now has a "Find on MFB" button. It pre-fills a search from the filename and lets you pick the correct track from results. No login required to search.
- **Transport bar redesigned** — True three-column layout: time display and album art thumbnail on the left, transport buttons perfectly centred, master volume on the right. The thumbnail is clickable to open the Now Playing overlay.
- **Version and update status in transport bar** — The version number sits at the bottom right of the transport bar. Click it to check for updates; it shows checking, up to date, download progress, and a restart prompt when an update is ready. Update status is also in File → Check for Updates.

## v0.8.2

- **Open Recent** — File menu now lists recently opened sessions with full path tooltips.

## v0.8.1

- **Sharper waveforms** — Waveform extraction now reads at 48 kHz (was 8 kHz) and renders a true two-sided min/max envelope. Fade-ins and quiet passages no longer look quantized into blocky steps. Memory stays bounded regardless of clip length thanks to a streaming bucket extractor.
- **File → Rebuild Waveforms** — New menu item clears every cached waveform in the session and re-extracts at the current zoom. Useful after the resolution upgrade above, or any time a waveform looks wrong.
- **File → Export Waveform Data…** — Dump the cached peak data for every clip (with file metadata) to a JSON file for troubleshooting. One file, easy to share.

## v0.8.0

- **Markers removed** — Markers have been removed from the timeline. Segments cover the same organisational need with a cleaner workflow; use segments to label and divide your session.
- **Tracklist PDF grouped by segment** — The PDF export now groups tracks under their containing segment, with H:MM:SS timestamp display for sessions longer than an hour.

## v0.7.9

- **Mac auto-update fixed** — Earlier Mac builds shipped only the `.dmg`, but macOS's auto-updater (Squirrel.Mac) needs a `.zip` of the `.app` bundle to apply updates. Releases now ship both, so updates download and install correctly instead of hanging on "Downloading update…" forever. If you've been stuck on a frozen update spinner, fully quit Limina Mix (Cmd-Q) and relaunch — the next check will succeed.
- **Manual "Check for updates" button** — Added in v0.7.8; combined with the v0.7.9 fix it now does what it says on the tin.
