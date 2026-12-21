import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'

interface Fumetto {
  testo: string
  /** dove sta il comando sullo schermo */
  r: DOMRect
  /** dentro una finestra aperta il fumetto va lì, se no resterebbe sotto la finestra */
  dove: Element
}

const MARGINE = 8

/**
 * Sul computer: fermando il mouse mezzo secondo su un comando (o arrivandoci col Tab) compare un fumetto
 * che dice a cosa serve. Il testo è nell'attributo data-aiuto del comando o del gruppo che lo contiene.
 * Sul telefono non c'è il mouse: lì ci sono i tasti "?".
 */
export function Suggerimento() {
  const [fumetto, setFumetto] = useState<Fumetto | null>(null)
  const [stile, setStile] = useState<CSSProperties>({ visibility: 'hidden' })
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let via: ReturnType<typeof setTimeout> | undefined
    let bersaglio: Element | null = null
    let visibile = false

    const nascondi = () => {
      clearTimeout(timer)
      clearTimeout(via)
      bersaglio = null
      visibile = false
      setFumetto(null)
    }
    const mostra = (el: Element) => {
      clearTimeout(via)
      if (el === bersaglio) return
      clearTimeout(timer)
      setFumetto(null)
      visibile = false
      bersaglio = el
      timer = setTimeout(() => {
        const testo = el.getAttribute('data-aiuto')
        if (!testo || !el.isConnected) return
        visibile = true
        setFumetto({ testo, r: el.getBoundingClientRect(), dove: el.closest('dialog[open]') ?? document.body })
      }, 500)
    }
    const trova = (t: EventTarget | null) => (t instanceof Element ? t.closest('[data-aiuto]') : null)

    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      // col mouse sopra il fumetto resta: si può leggere con calma
      if (e.target instanceof Element && e.target.closest('.fumetto')) return clearTimeout(via)
      const el = trova(e.target)
      if (el) return mostra(el)
      // un attimo di tempo per passare dal comando al fumetto
      clearTimeout(via)
      if (visibile) via = setTimeout(nascondi, 300)
      else nascondi()
    }
    const onFocus = (e: FocusEvent) => {
      // solo col Tab: dopo un clic il fuoco non è "visibile" e il fumetto non serve
      const el = e.target instanceof Element && e.target.matches(':focus-visible') ? trova(e.target) : null
      if (el) mostra(el)
      else nascondi()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') nascondi()
    }
    document.addEventListener('pointerover', onOver)
    document.addEventListener('focusin', onFocus)
    document.addEventListener('pointerdown', nascondi, true)
    document.addEventListener('scroll', nascondi, true)
    document.addEventListener('keydown', onKey)
    window.addEventListener('blur', nascondi)
    return () => {
      clearTimeout(timer)
      clearTimeout(via)
      document.removeEventListener('pointerover', onOver)
      document.removeEventListener('focusin', onFocus)
      document.removeEventListener('pointerdown', nascondi, true)
      document.removeEventListener('scroll', nascondi, true)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('blur', nascondi)
    }
  }, [])

  // misurato il fumetto: centrato sul comando, sopra (o sotto se non c'è posto), sempre dentro lo schermo
  useLayoutEffect(() => {
    if (!fumetto || !ref.current) return setStile({ visibility: 'hidden' })
    const { width, height } = ref.current.getBoundingClientRect()
    const { r } = fumetto
    const left = Math.min(Math.max(MARGINE, r.left + r.width / 2 - width / 2), window.innerWidth - width - MARGINE)
    const top = r.top - height - MARGINE >= MARGINE ? r.top - height - MARGINE : r.bottom + MARGINE
    setStile({ left, top })
  }, [fumetto])

  if (!fumetto) return null
  return createPortal(
    <div ref={ref} className="fumetto" role="tooltip" style={stile}>
      {fumetto.testo}
    </div>,
    fumetto.dove,
  )
}
