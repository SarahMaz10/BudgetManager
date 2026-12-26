import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Donut } from './Donut'
import { MonthsChart } from './MonthsChart'
import { PaceChart } from './PaceChart'
import { useData } from '../lib/store'
import { COLORS, summary } from '../lib/selectors'
import { eurosShort } from '../lib/format'
import type { Period } from '../lib/types'

type View = 'split' | 'pace' | 'months'

const VIEWS: { id: View; label: string; title: string }[] = [
  { id: 'split', label: 'Répartition', title: 'Par catégorie' },
  { id: 'pace', label: 'Rythme', title: 'Par jour' },
  { id: 'months', label: 'Évolution', title: 'Par mois' },
]

/** Les graphiques : où part l'argent, à quel rythme, et ce qui change d'un mois à l'autre */
export function Insights({ periods }: { periods: Period[] }) {
  const [view, setView] = useState<View>('split')
  const [index, setIndex] = useState(0)
  const at = Math.min(index, periods.length - 1)
  const period = periods[at]

  return (
    <section className="card" aria-label="Graphiques">
      <div className="seg" role="group" aria-label="Choix du graphique">
        {VIEWS.map(v => (
          <button type="button" key={v.id} className={v.id === view ? 'on' : ''} aria-pressed={v.id === view} onClick={() => setView(v.id)}>
            {v.label}
          </button>
        ))}
      </div>
      <div className="card-top">
        <h2 className="block-title">{VIEWS.find(v => v.id === view)?.title}</h2>
        {view !== 'months' && (
          <div className="pager">
            {periods.length > 1 && (
              <button type="button" className="icon-btn" aria-label="Mois précédent" disabled={at >= periods.length - 1} onClick={() => setIndex(at + 1)}>
                <ChevronLeft size={16} />
              </button>
            )}
            <span className="pager-label">{period.label}</span>
            {periods.length > 1 && (
              <button type="button" className="icon-btn" aria-label="Mois suivant" disabled={at === 0} onClick={() => setIndex(at - 1)}>
                <ChevronRight size={16} />
              </button>
            )}
          </div>
        )}
      </div>
      {view === 'split' ? (
        <Split period={period} />
      ) : view === 'pace' ? (
        <PaceChart key={period.id} period={period} previous={periods[at + 1]} />
      ) : (
        <MonthsChart periods={periods} />
      )}
    </section>
  )
}

/** La répartition d'un mois par catégorie */
function Split({ period }: { period: Period }) {
  const s = useData()
  const sum = summary(s, period)
  const parts = sum.budgets
    .map((b, i) => ({ key: b.id, value: Math.max(0, sum.spentMap.get(b.id) ?? 0), color: COLORS[i % COLORS.length], budget: b }))
    .filter(p => p.value > 0)
    .sort((a, b) => b.value - a.value)
  const total = parts.reduce((a, p) => a + p.value, 0)

  if (!parts.length) return <p className="hint">Pas encore de dépense ce mois-là.</p>
  return (
    <div className="donut-wrap">
      <Donut parts={parts}>
        <span className="donut-k">Dépensé</span>
        <span className="donut-v">{eurosShort(total)}</span>
      </Donut>
      <ul className="legend">
        {parts.map(p => (
          <li key={p.key}>
            <span className="legend-dot" style={{ background: p.color }} />
            <span className="legend-name">
              {p.budget.emoji} {p.budget.name}
            </span>
            <span className="legend-v">{eurosShort(p.value)}</span>
            <span className="legend-pct">{Math.round((p.value / total) * 100)} %</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
