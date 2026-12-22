import { useRef } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { addDays, dayTitle, fromISO, monthTitle, todayISO, weekStart } from '../lib/format'

const DAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']

interface Props {
  start: string
  onWeek: (start: string) => void
  selected: string | null
  onSelect: (day: string | null) => void
  /** Jours où il s'est passé quelque chose */
  marked: Set<string>
}

/** Une semaine à la fois ; toucher un jour n'affiche que ce jour-là, glisser change de semaine */
export function WeekStrip({ start, onWeek, selected, onSelect, marked }: Props) {
  const today = todayISO()
  const thisWeek = weekStart(today)
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  const swipe = useRef<{ x: number; y: number } | null>(null)
  const swipedAt = useRef(0)

  return (
    <section className="card week" aria-label="Semaine">
      <div className="week-head">
        <h2 className="week-month">{monthTitle(addDays(start, 3))}</h2>
        {selected ? (
          <button type="button" className="week-link" onClick={() => onSelect(null)}>
            <X size={14} /> Tout voir
          </button>
        ) : start !== thisWeek ? (
          <button type="button" className="week-link" onClick={() => onWeek(thisWeek)}>
            Aujourd’hui
          </button>
        ) : null}
      </div>
      <div
        className="week-row"
        onPointerDown={e => { swipe.current = { x: e.clientX, y: e.clientY } }}
        onPointerUp={e => {
          const s = swipe.current
          swipe.current = null
          if (!s) return
          const dx = e.clientX - s.x
          if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - s.y)) {
            swipedAt.current = performance.now()
            onWeek(addDays(start, dx < 0 ? 7 : -7))
          }
        }}
        onPointerCancel={() => { swipe.current = null }}
        onClickCapture={e => {
          if (performance.now() - swipedAt.current < 350) {
            e.preventDefault()
            e.stopPropagation()
          }
        }}
      >
        <button type="button" className="week-arrow" aria-label="Semaine précédente" onClick={() => onWeek(addDays(start, -7))}>
          <ChevronLeft size={18} />
        </button>
        {days.map((d, i) => (
          <button
            type="button"
            key={d}
            className={`week-day${d === selected ? ' on' : ''}${d === today ? ' today' : ''}`}
            aria-pressed={d === selected}
            aria-label={dayTitle(d)}
            onClick={() => onSelect(d === selected ? null : d)}
          >
            <span className="week-dow">{DAYS[i]}</span>
            <span className="week-num">{fromISO(d).getDate()}</span>
            <span className={`week-dot${marked.has(d) ? ' on' : ''}`} />
          </button>
        ))}
        <button type="button" className="week-arrow" aria-label="Semaine suivante" onClick={() => onWeek(addDays(start, 7))}>
          <ChevronRight size={18} />
        </button>
      </div>
    </section>
  )
}
