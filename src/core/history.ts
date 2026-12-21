// Annulla e Ripeti: le versioni del beat prima e dopo, come un nastro che si riavvolge.

export const HISTORY_MAX = 100
/** due modifiche dello stesso gesto (una manopola girata) entro questo tempo sono un passo solo */
export const GROUP_MS = 1000

export interface History<T> {
  past: T[]
  future: T[]
  /** il gesto dell'ultima modifica, per unire i passi di una manopola */
  group: string | null
  time: number
}

export const emptyHistory = <T>(): History<T> => ({ past: [], future: [], group: null, time: 0 })

/** Prima di una modifica: ricorda la versione di prima, salvo che sia lo stesso gesto di poco fa */
export function remember<T>(h: History<T>, before: T, group: string | undefined, now: number): History<T> {
  if (group && h.group === group && now - h.time < GROUP_MS) return { ...h, future: [], time: now }
  return { past: [...h.past, before].slice(-HISTORY_MAX), future: [], group: group ?? null, time: now }
}

/** Torna alla versione prima; null se non c'è */
export function undo<T>(h: History<T>, current: T): { history: History<T>; value: T } | null {
  const value = h.past[h.past.length - 1]
  if (value === undefined) return null
  return { value, history: { past: h.past.slice(0, -1), future: [current, ...h.future], group: null, time: 0 } }
}

/** Rifà la modifica annullata; null se non c'è */
export function redo<T>(h: History<T>, current: T): { history: History<T>; value: T } | null {
  const value = h.future[0]
  if (value === undefined) return null
  return { value, history: { past: [...h.past, current].slice(-HISTORY_MAX), future: h.future.slice(1), group: null, time: 0 } }
}
