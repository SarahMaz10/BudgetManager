import { useState } from 'react'
import { Search } from 'lucide-react'
import { Donut } from '../components/Donut'
import { ExpenseRow } from '../components/ExpenseRow'
import { useData } from '../lib/store'
import { byDateDesc, byStartDesc, COLORS, net, summary } from '../lib/selectors'
import { dayLong, euros, eurosShort } from '../lib/format'
import type { Expense } from '../lib/types'

export function Expenses() {
  const s = useData()
  const periods = [...s.periods].sort(byStartDesc)
  const [periodId, setPeriodId] = useState(periods[0]?.id ?? '')
  const [query, setQuery] = useState('')
  const period = periods.find(p => p.id === periodId) ?? periods[0]

  if (!period) {
    return (
      <>
        <header className="page-head">
          <div>
            <p className="eyebrow">Historique</p>
            <h1 className="page-title">Dépenses</h1>
          </div>
        </header>
        <p className="empty-note">Tes dépenses apparaîtront ici dès que tu auras commencé ton premier mois.</p>
      </>
    )
  }

  const sum = summary(s, period)
  const parts = sum.budgets
    .map((b, i) => ({ key: b.id, value: Math.max(0, sum.spentMap.get(b.id) ?? 0), color: COLORS[i % COLORS.length], budget: b }))
    .filter(p => p.value > 0)
    .sort((a, b) => b.value - a.value)
  const total = parts.reduce((a, p) => a + p.value, 0)

  const budgetName = new Map(sum.budgets.map(b => [b.id, b.name]))
  const q = query.trim().toLocaleLowerCase('fr')
  const list = s.expenses
    .filter(e => e.period_id === period.id)
    .filter(e => !q || `${e.note ?? ''} ${budgetName.get(e.budget_id) ?? ''} ${e.payment_method ?? ''}`.toLocaleLowerCase('fr').includes(q))
    .sort(byDateDesc)

  const days: [string, Expense[]][] = []
  for (const e of list) {
    const last = days[days.length - 1]
    if (last && last[0] === e.spent_on) last[1].push(e)
    else days.push([e.spent_on, [e]])
  }

  return (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">Historique</p>
          <h1 className="page-title">Dépenses</h1>
        </div>
      </header>

      {periods.length > 1 && (
        <div className="period-chips" role="tablist" aria-label="Mois">
          {periods.map(p => (
            <button
              type="button"
              role="tab"
              aria-selected={p.id === period.id}
              key={p.id}
              className={`chip${p.id === period.id ? ' on' : ''}`}
              onClick={() => setPeriodId(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>
      )}

      <section className="card">
        <h2 className="block-title">Répartition · {period.label}</h2>
        {parts.length ? (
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
        ) : (
          <p className="hint">Pas encore de dépense ce mois-ci.</p>
        )}
      </section>

      <label className="search">
        <Search size={16} aria-hidden="true" />
        <input type="search" placeholder="Chercher une dépense" value={query} onChange={e => setQuery(e.target.value)} aria-label="Chercher une dépense" />
      </label>

      {days.length ? (
        days.map(([day, items]) => (
          <section key={day} className="day">
            <h3 className="day-title">
              <span>{dayLong(day)}</span>
              <span>−{euros(items.reduce((a, e) => a + net(e), 0))}</span>
            </h3>
            <div className="list">
              {items.map(e => (
                <ExpenseRow key={e.id} expense={e} showCategory />
              ))}
            </div>
          </section>
        ))
      ) : (
        <p className="empty-note">{q ? 'Aucune dépense ne correspond.' : 'Aucune dépense ce mois-ci.'}</p>
      )}
    </>
  )
}
