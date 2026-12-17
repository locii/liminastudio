import { useLibraryStore } from '../../store/libraryStore'
import { displayedArtist } from '../libraryTrackDisplay'
import { generatePlan } from './generate'
import { recentFileIds } from './history'
import { CURATOR_TEMPLATES, curatorTemplate } from './templates'
import type { CuratorPlan } from './types'

type CuratorDevApi = {
  templates: string[]
  generate: (templateId?: string, minutes?: number, seed?: number) => CuratorPlan | null
}

declare global {
  interface Window {
    __curator?: CuratorDevApi
  }
}

const clock = (sec: number): string =>
  `${Math.floor(sec / 3600)}:${String(Math.floor((sec % 3600) / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`

/**
 * Dev-only console hook for trying the curator engine on the real library
 * before it has a UI:  window.__curator.generate('holotropic-3h', 180, 42)
 */
export function installCuratorDevHook(): void {
  window.__curator = {
    templates: CURATOR_TEMPLATES.map((t) => t.id),
    generate: (templateId = 'holotropic-3h', minutes, seed = Date.now() % 100000) => {
      const arc = curatorTemplate(templateId)
      if (!arc) {
        console.warn(`[curator] unknown template "${templateId}"`)
        return null
      }
      const st = useLibraryStore.getState()
      const byId = new Map(st.files.map((f) => [f.id, f]))
      const t0 = performance.now()
      const plan = generatePlan({
        arc,
        totalSec: (minutes ?? arc.defaultMinutes) * 60,
        pool: st.files.filter((f) => f.filePath),
        recentFileIds: recentFileIds(st.mixSessions),
        fadeSec: st.mixFadeMs / 1000,
        seed,
      })
      console.log(`[curator] ${arc.name}, seed ${seed}: ${plan.tracks.length} tracks, ${clock(plan.totalSec)} in ${(performance.now() - t0).toFixed(0)}ms`)
      console.table(plan.phases.map((r) => ({
        phase: r.phaseId, start: clock(r.startSec), end: clock(r.endSec),
        candidates: r.candidates, good: r.goodCandidates, meanFit: r.meanFit.toFixed(2), thin: r.thin,
      })))
      console.table(plan.tracks.map((t) => {
        const f = byId.get(t.fileId)
        return {
          start: clock(t.startSec), phase: t.phaseId, title: f?.trackTitle || f?.fileName,
          artist: f ? displayedArtist(f) : '', fit: t.fit.toFixed(2), score: t.score.toFixed(2), why: t.reasons.join(' · '),
        }
      }))
      return plan
    },
  }
}
