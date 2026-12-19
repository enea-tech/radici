import { useRef, type MouseEvent, type PointerEvent, type TouchEvent } from 'react'

const ATTESA_MS = 450 // quanto tenere premuto
const TOLLERANZA_PX = 10 // il dito può muoversi un po' senza annullare

/** Pressione lunga (dito o mouse) e tasto destro. Il timer è solo per l'interfaccia, non per l'audio. */
export function useLongPress(onLongPress: () => void) {
  const timer = useRef<number | undefined>(undefined)
  const start = useRef({ x: 0, y: 0 })
  const fired = useRef(false)
  const cancel = () => window.clearTimeout(timer.current)

  return {
    handlers: {
      onPointerDown(e: PointerEvent) {
        if (e.button !== 0) return
        fired.current = false
        start.current = { x: e.clientX, y: e.clientY }
        cancel()
        timer.current = window.setTimeout(() => {
          fired.current = true
          onLongPress()
        }, ATTESA_MS)
      },
      onPointerMove(e: PointerEvent) {
        if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > TOLLERANZA_PX) cancel()
      },
      onPointerUp: cancel,
      onPointerCancel: cancel,
      onPointerLeave: cancel,
      onTouchEnd(e: TouchEvent) {
        // il dito che si alza dopo la pressione lunga non deve "cliccare" il menu appena comparso
        if (fired.current) e.preventDefault()
      },
      onContextMenu(e: MouseEvent) {
        // tasto destro del mouse, o pressione lunga su Android (può arrivare prima del timer)
        e.preventDefault()
        cancel()
        if (!fired.current) onLongPress()
        fired.current = true
      },
    },
    /** true se il click chiude una pressione lunga: quel click va ignorato (da tastiera detail è 0) */
    consumeLong(e: MouseEvent) {
      const long = fired.current && e.detail !== 0
      fired.current = false
      return long
    },
  }
}
