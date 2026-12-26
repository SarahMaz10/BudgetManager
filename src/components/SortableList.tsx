import { useEffect, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { GripVertical } from 'lucide-react'

interface Item {
  id: string
  name: string
}

interface Props<T extends Item> {
  items: T[]
  children: (item: T) => ReactNode
  onReorder: (ids: string[]) => void
}

/** Appui sur la ligne avant de pouvoir la déplacer ; la poignée, elle, réagit tout de suite */
const HOLD_MS = 280
const SETTLE_MS = 180
/** Près du bord du panneau, la liste défile toute seule */
const EDGE = 64

interface Drag {
  rows: HTMLElement[]
  tops: number[]
  heights: number[]
  ids: string[]
  from: number
  to: number
  pointer: number
  y0: number
  y: number
  scroller: HTMLElement | null
  scroll0: number
  frame: number
}

const move = (ids: string[], from: number, to: number) => {
  const next = [...ids]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

/** Liste dont on change l'ordre en glissant une ligne plus haut ou plus bas */
export function SortableList<T extends Item>({ items, children, onReorder }: Props<T>) {
  const list = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const press = useRef<{ pointer: number; x: number; y: number; timer: number } | null>(null)
  const settling = useRef(0)
  const draggedAt = useRef(-Infinity)

  function cancelPress() {
    clearTimeout(press.current?.timer)
    press.current = null
  }

  useEffect(() => {
    const el = list.current
    if (!el) return
    // Une fois la ligne attrapée, le doigt la déplace au lieu de faire défiler le panneau
    const hold = (e: Event) => {
      if (drag.current && e.cancelable) e.preventDefault()
    }
    el.addEventListener('touchmove', hold, { passive: false })
    return () => {
      el.removeEventListener('touchmove', hold)
      cancelPress()
      clearTimeout(settling.current)
      cancelAnimationFrame(drag.current?.frame ?? 0)
    }
  }, [])

  function start(index: number, pointer: number, y: number) {
    const el = list.current
    if (!el || drag.current || settling.current) return
    const rows = [...el.children] as HTMLElement[]
    const box = el.getBoundingClientRect()
    const rects = rows.map(r => r.getBoundingClientRect())
    const scroller = el.closest<HTMLElement>('.sheet-body')
    drag.current = {
      rows, from: index, to: index, pointer, y0: y, y, scroller,
      tops: rects.map(r => r.top - box.top),
      heights: rects.map(r => r.height),
      ids: items.map(i => i.id),
      scroll0: scroller?.scrollTop ?? 0,
      frame: 0,
    }
    el.setPointerCapture(pointer)
    el.classList.add('is-sorting')
    rows[index].classList.add('is-dragged')
    tick()
  }

  /** Place la ligne sous le doigt, écarte les autres et fait défiler près des bords */
  function tick() {
    const d = drag.current
    if (!d) return
    const { rows, tops, heights, from, scroller } = d
    if (scroller && Math.abs(d.y - d.y0) > 8) {
      const box = scroller.getBoundingClientRect()
      const over = d.y < box.top + EDGE ? d.y - box.top - EDGE : d.y > box.bottom - EDGE ? d.y - box.bottom + EDGE : 0
      if (over) scroller.scrollTop += Math.max(-12, Math.min(12, over / 5))
    }
    const last = rows.length - 1
    const wanted = d.y - d.y0 + (scroller ? scroller.scrollTop - d.scroll0 : 0)
    const dy = Math.max(-tops[from], Math.min(tops[last] + heights[last] - tops[from] - heights[from], wanted))
    const top = tops[from] + dy
    const bottom = top + heights[from]

    let to = from
    rows.forEach((row, i) => {
      if (i === from) return
      const middle = tops[i] + heights[i] / 2
      const shift = i < from && top < middle ? 1 : i > from && bottom > middle ? -1 : 0
      to -= shift
      row.style.transform = shift ? `translateY(${shift * heights[from]}px)` : ''
    })
    d.to = to
    rows[from].style.transform = `translateY(${dy}px)`
    d.frame = requestAnimationFrame(tick)
  }

  function end(cancelled: boolean) {
    const d = drag.current
    if (!d) return
    cancelAnimationFrame(d.frame)
    drag.current = null
    draggedAt.current = performance.now()
    const { rows, heights, from, ids } = d
    const to = cancelled ? from : d.to
    if (cancelled) rows.forEach((r, i) => { if (i !== from) r.style.transform = '' })

    // La ligne finit sa course dans sa nouvelle place, puis la liste est vraiment réordonnée
    const crossed = to > from ? heights.slice(from + 1, to + 1) : heights.slice(to, from)
    const rest = crossed.reduce((a, h) => a + h, 0) * (to > from ? 1 : -1)
    rows[from].classList.add('is-settling')
    rows[from].style.transform = `translateY(${rest}px)`
    settling.current = window.setTimeout(() => {
      settling.current = 0
      list.current?.classList.remove('is-sorting')
      rows[from].classList.remove('is-dragged', 'is-settling')
      if (to !== from) flushSync(() => onReorder(move(ids, from, to)))
      rows.forEach(r => { r.style.transform = '' })
    }, SETTLE_MS)
  }

  function onPointerDown(e: PointerEvent) {
    if (drag.current || (e.pointerType === 'mouse' && e.button !== 0)) return
    const target = e.target as Element
    const index = [...(list.current?.children ?? [])].findIndex(r => r.contains(target))
    if (index < 0) return
    const { pointerId, clientX, clientY } = e
    cancelPress()
    if (target.closest('.grip')) return start(index, pointerId, clientY)
    press.current = {
      pointer: pointerId, x: clientX, y: clientY,
      timer: window.setTimeout(() => {
        press.current = null
        start(index, pointerId, clientY)
      }, HOLD_MS),
    }
  }

  function onPointerMove(e: PointerEvent) {
    if (drag.current?.pointer === e.pointerId) drag.current.y = e.clientY
    const p = press.current
    // Bouger avant la fin de l'appui : c'est un défilement
    if (p?.pointer === e.pointerId && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) cancelPress()
  }

  function onPointerEnd(e: PointerEvent) {
    if (press.current?.pointer === e.pointerId) cancelPress()
    if (drag.current?.pointer === e.pointerId) end(e.type === 'pointercancel')
  }

  function onKeyDown(e: KeyboardEvent, index: number) {
    const to = index + (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0)
    if (to === index || to < 0 || to >= items.length || drag.current || settling.current) return
    e.preventDefault()
    onReorder(move(items.map(i => i.id), index, to))
  }

  return (
    <div
      ref={list}
      className="list sortable"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onContextMenu={e => e.preventDefault()}
      onClickCapture={e => {
        // Relâcher la ligne ne doit pas ouvrir sa fiche
        if (performance.now() - draggedAt.current < 350) {
          e.preventDefault()
          e.stopPropagation()
        }
      }}
    >
      {items.map((item, i) => (
        <div className="list-row with-actions" key={item.id}>
          {children(item)}
          <button type="button" className="grip" aria-label={`Déplacer ${item.name}`} onKeyDown={e => onKeyDown(e, i)}>
            <GripVertical size={20} />
          </button>
        </div>
      ))}
    </div>
  )
}
