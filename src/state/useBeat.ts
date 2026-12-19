// Lo stato dell'app in un posto solo: il beat e cosa sta facendo l'audio.
import { create } from 'zustand'
import { applyGroove, createProject, type Project } from '../core/project'
import { GROOVES, START_GROOVE_ID } from '../data/grooves'

export type AudioStatus = 'spento' | 'carica' | 'suona' | 'errore' | 'nonSupportato'

interface BeatState {
  project: Project
  grooveId: string
  /** il beat è stato cambiato a mano dopo l'ultimo groove */
  edited: boolean
  audio: AudioStatus
  /** step che si sente adesso, -1 da fermo */
  playhead: number
  /** ogni modifica passa da una funzione di src/core */
  edit: (change: (p: Project) => Project) => void
  chooseGroove: (id: string) => void
}

const startGroove = GROOVES.find((g) => g.id === START_GROOVE_ID) ?? GROOVES[0]

export const useBeat = create<BeatState>()((set) => ({
  project: applyGroove(createProject(), startGroove),
  grooveId: startGroove.id,
  edited: false,
  audio: 'spento',
  playhead: -1,
  edit: (change) => set((s) => ({ project: change(s.project), edited: true })),
  chooseGroove: (id) => {
    const groove = GROOVES.find((g) => g.id === id)
    if (groove) set((s) => ({ project: applyGroove(s.project, groove), grooveId: id, edited: false }))
  },
}))
