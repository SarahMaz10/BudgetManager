import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Donut } from '../components/Donut'
import { MonthsChart } from '../components/MonthsChart'
import { PaceChart } from '../components/PaceChart'
import { useData } from '../lib/store'
import { byStartDesc, COLORS, summary } from '../lib/selectors'
import { eurosShort } from '../lib/format'
import type { Period } from '../lib/types'

/** Les graphiques : où part l'argent, à quel rythme, et ce qui change d'un mois à l'autre */
export function Charts() {
  const s = useData()
  const periods = [...s.periods].sort(byStartDesc)
  const [index, setIndex] = useState(0)
  const at = Math.min(index, periods.length - 1)
  const period = periods[at]

  return (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">Mon argent</p>
          <h1 className="page-title">Graphiques</h1>
        </div>
      </header>

      {!period ? (
        <p className="empty-note">Tes graphiques apparaîtront ici dès que tu auras commencé ton premier mois.</p>
      ) : (
        <>
          {/* Le mois choisi vaut pour la répartition et le rythme ; l'évolution montre tous les mois */}
          <div className="pager" role="group" aria-label="Mois affiché">
            <button type="button" className="icon-btn" aria-label="Mois précédent" disabled={at >= periods.length - 1} onClick={() => setIndex(at + 1)}>
              <ChevronLeft size={18} />
            </button>
            <span className="pager-label" aria-live="polite">{period.label}</span>
            <button type="button" className="icon-btn" aria-label="Mois suivant" disabled={at === 0} onClick={() => setIndex(at - 1)}>
              <ChevronRight size={18} />
            </button>
          </div>

          <section className="card">
            <CardHead title="Répartition" sub="Par catégorie" />
            <Split period={period} />
          </section>

          <section className="card">
            <CardHead title="Rythme" sub="Jour après jour" />
            <PaceChart key={period.id} period={period} previous={periods[at + 1]} />
          </section>

          <section className="card">
            <CardHead title="Évolution" sub="Mois par mois" />
            <MonthsChart periods={periods} />
          </section>
        </>
      )}
    </>
  )
}

function CardHead({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="card-top">
      <h2 className="block-title">{title}</h2>
      <span className="card-sub">{sub}</span>
    </div>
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
