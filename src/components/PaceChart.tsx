import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useData } from '../lib/store'
import { incomesOf, pace } from '../lib/selectors'
import { addDays, dayMonth, euros, eurosRound, fromISO } from '../lib/format'
import type { Period } from '../lib/types'

const H = 196
const TOP = 20
const BOTTOM = 24
const LEFT = 50
const RIGHT = 8

/** Un pas "rond" pour l'axe, en centimes, qui donne 4 graduations au plus */
function axisStep(max: number) {
  for (let unit = 1000; ; unit *= 10) {
    for (const k of [1, 2, 2.5, 5]) if (unit * k * 4 >= max) return unit * k
  }
}

const shortDay = (iso: string) => fromISO(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })

/** Dépenses cumulées depuis la paie, comparées au mois d'avant et aux revenus */
export function PaceChart({ period, previous }: { period: Period; previous?: Period }) {
  const s = useData()
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  /** Le jour montré du doigt ; sinon, le dernier jour connu */
  const [picked, setPicked] = useState<number | null>(null)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    watch.observe(el)
    // Toucher ailleurs revient au dernier jour
    const onDown = (e: Event) => {
      if (!el.contains(e.target as Node)) setPicked(null)
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => {
      watch.disconnect()
      document.removeEventListener('pointerdown', onDown, true)
    }
  }, [])

  const now = pace(s, period)
  const before = previous ? pace(s, previous) : null
  const income = incomesOf(s, period.id).reduce((a, i) => a + i.amount, 0)

  const days = Math.max(now.days, before?.days ?? 0)
  const last = now.totals.length - 1
  const day = picked ?? last
  const spent = day <= last ? now.totals[day] : null
  const spentBefore = before ? before.totals[Math.min(day, before.totals.length - 1)] : null

  const step = axisStep(Math.max(income, now.totals[last], before?.totals[before.totals.length - 1] ?? 0, 100))
  const top = step * Math.ceil(Math.max(income, now.totals[last], before?.totals[before.totals.length - 1] ?? 0, 100) / step)
  const x = (d: number) => LEFT + (d / Math.max(1, days - 1)) * (width - LEFT - RIGHT)
  const y = (v: number) => TOP + (1 - v / top) * (H - TOP - BOTTOM)
  const line = (totals: number[]) => totals.map((v, d) => `${d ? 'L' : 'M'}${x(d).toFixed(1)} ${y(v).toFixed(1)}`).join('')

  const date = addDays(period.start_date, day)
  const gap = spent !== null && spentBefore !== null ? spent - spentBefore : null
  const note =
    spent === null
      ? `Le ${dayMonth(date)} n’est pas encore passé.`
      : gap !== null
        ? `Au ${dayMonth(date)}, ${gap === 0 ? 'autant que' : `${euros(Math.abs(gap))} de ${gap > 0 ? 'plus' : 'moins'} que`} le mois d’avant au même moment.`
        : `Au ${dayMonth(date)}, ${spent <= income ? `il reste ${euros(income - spent)} sur tes revenus` : `${euros(spent - income)} de plus que tes revenus`}.`

  function pick(e: PointerEvent) {
    const rect = box.current?.getBoundingClientRect()
    if (!rect) return
    const d = Math.round(((e.clientX - rect.left - LEFT) / (width - LEFT - RIGHT)) * (days - 1))
    setPicked(Math.max(0, Math.min(days - 1, d)))
  }

  function onKeyDown(e: KeyboardEvent) {
    const d = e.key === 'ArrowLeft' ? day - 1 : e.key === 'ArrowRight' ? day + 1 : null
    if (d === null) return
    e.preventDefault()
    setPicked(Math.max(0, Math.min(days - 1, d)))
  }

  return (
    <>
      <div className="readout">
        <div className="readout-values">
          <div>
            <span className="readout-k"><span className="readout-key" /><span>{period.label}</span></span>
            <span className="readout-v">{spent === null ? '–' : euros(spent)}</span>
          </div>
          {previous && spentBefore !== null && (
            <div>
              <span className="readout-k"><span className="readout-key is-dim" /><span>{previous.label}</span></span>
              <span className="readout-v">{euros(spentBefore)}</span>
            </div>
          )}
        </div>
        <p className="readout-note">{note}</p>
      </div>
      <div
        ref={box}
        className="pace"
        role="slider"
        tabIndex={0}
        aria-label="Dépenses cumulées, jour par jour"
        aria-valuemin={1}
        aria-valuemax={days}
        aria-valuenow={day + 1}
        aria-valuetext={`${spent === null ? '' : `${euros(spent)} dépensés. `}${note}`}
        onPointerDown={pick}
        onPointerMove={pick}
        onPointerLeave={e => { if (e.pointerType === 'mouse') setPicked(null) }}
        onKeyDown={onKeyDown}
      >
        {width > 0 && (
          <svg width={width} height={H} aria-hidden="true">
            {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map(v => (
              <g key={v}>
                <line className="pace-grid" x1={LEFT} x2={width - RIGHT} y1={y(v)} y2={y(v)} />
                <text className="pace-tick" x={LEFT - 8} y={y(v) + 4} textAnchor="end">{eurosRound(v)}</text>
              </g>
            ))}
            {[0, Math.round((days - 1) / 2), days - 1].filter((d, i, all) => all.indexOf(d) === i).map((d, i) => (
              <text key={d} className="pace-tick" x={x(d)} y={H - 6} textAnchor={i === 0 ? 'start' : i === 1 ? 'middle' : 'end'}>
                {shortDay(addDays(period.start_date, d))}
              </text>
            ))}
            {income > 0 && <line className="pace-limit" x1={LEFT} x2={width - RIGHT} y1={y(income)} y2={y(income)} />}
            <line className="pace-cross" x1={x(day)} x2={x(day)} y1={TOP} y2={H - BOTTOM} />
            {before && <path className="pace-line is-dim" d={line(before.totals)} />}
            <path className="pace-area" d={`${line(now.totals)}L${x(last)} ${y(0)}L${x(0)} ${y(0)}Z`} />
            <path className="pace-line" d={line(now.totals)} />
            {income > 0 && (
              <text className="pace-limit-label" x={LEFT + 6} y={y(income) - 6}>Revenus {eurosRound(income)}</text>
            )}
            {before && spentBefore !== null && <circle className="pace-dot is-dim" cx={x(Math.min(day, before.days - 1))} cy={y(spentBefore)} r={5} />}
            {spent !== null && <circle className="pace-dot" cx={x(day)} cy={y(spent)} r={5} />}
          </svg>
        )}
      </div>
    </>
  )
}
