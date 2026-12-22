import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export interface SwipeAction {
  label: string
  Icon: LucideIcon
  tone: 'blue' | 'violet' | 'red' | 'gold'
  onClick: () => void
}

const BTN = 72
const GAP = 6

// Une seule ligne ouverte à la fois dans toute l'appli
let closeOpened: (() => void) | null = null

interface Drag {
  id: number
  x0: number
  y0: number
  from: number
  x: number
  t: number
  v: number
  active: boolean
}

/** Ligne qu'on fait glisser vers la gauche pour faire apparaître des boutons, comme dans Mail */
export function SwipeRow({ actions, children }: { actions: SwipeAction[]; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const draggedAt = useRef(0)
  const [open, setOpen] = useState(false)
  const width = actions.length * (BTN + GAP) + GAP

  const place = (x: number, animate: boolean) => {
    root.current?.classList.toggle('is-dragging', !animate)
    root.current?.style.setProperty('--x', `${x}px`)
  }

  const settle = (next: boolean) => {
    setOpen(next)
    place(next ? -width : 0, true)
  }

  useEffect(() => {
    if (!open) return
    const shut = () => settle(false)
    if (closeOpened) closeOpened()
    closeOpened = shut
    const onDown = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) shut()
    }
    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('scroll', shut, { capture: true, passive: true })
    return () => {
      document.removeEventListener('pointerdown', onDown, true)
      document.removeEventListener('scroll', shut, { capture: true })
      if (closeOpened === shut) closeOpened = null
    }
  }, [open, width])

  function onPointerDown(e: PointerEvent) {
    if (!actions.length || (e.pointerType === 'mouse' && e.button !== 0)) return
    const from = open ? -width : 0
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, from, x: from, t: e.timeStamp, v: 0, active: false }
  }

  function onPointerMove(e: PointerEvent) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.x0
    const dy = e.clientY - d.y0
    if (!d.active) {
      // Un geste vertical reste un défilement de la page
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        drag.current = null
        return
      }
      if (Math.abs(dx) < 8) return
      d.active = true
      root.current?.setPointerCapture(e.pointerId)
    }
    let x = Math.min(0, d.from + dx)
    if (x < -width) x = -width + (x + width) / 3
    d.v = (x - d.x) / Math.max(1, e.timeStamp - d.t)
    d.x = x
    d.t = e.timeStamp
    place(x, false)
  }

  function onPointerUp(e: PointerEvent) {
    const d = drag.current
    drag.current = null
    if (!d?.active || d.id !== e.pointerId) return
    draggedAt.current = performance.now()
    settle(d.v < -0.35 ? true : d.v > 0.35 ? false : d.x < -width / 2)
  }

  return (
    <div
      ref={root}
      className="swipe"
      style={{ '--w': `${width}px` } as CSSProperties}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClickCapture={e => {
        // Après un glissement, ou ligne ouverte : le toucher referme au lieu d'ouvrir la fiche
        const onContent = content.current?.contains(e.target as Node)
        if (performance.now() - draggedAt.current < 350 || (open && onContent)) {
          e.preventDefault()
          e.stopPropagation()
          if (open && onContent) settle(false)
        }
      }}
    >
      <div className="swipe-actions" inert={!open}>
        <div className="swipe-actions-inner">
          {actions.map(({ label, Icon, tone, onClick }) => (
            <button
              type="button"
              key={label}
              className={`swipe-btn is-${tone}`}
              onClick={() => {
                settle(false)
                onClick()
              }}
            >
              <Icon size={20} strokeWidth={2.2} />
              {label}
            </button>
          ))}
        </div>
      </div>
      <div ref={content} className="swipe-content">
        {children}
      </div>
    </div>
  )
}
