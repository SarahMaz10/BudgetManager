import { useState } from 'react'
import { useData } from '../lib/store'
import { catKey, net } from '../lib/selectors'
import { euros, eurosRound, shortLabel } from '../lib/format'
import type { Budget, Period } from '../lib/types'

const SHOWN = 6
/** Hauteur de la plus grande colonne ; le reste laisse la place au montant au-dessus */
const BAR_MAX = 126

/** Dépenses des derniers mois, au total ou pour une seule catégorie */
export function MonthsChart({ periods }: { periods: Period[] }) {
  const s = useData()
  const [cat, setCat] = useState<string | null>(null)
  const [picked, setPicked] = useState<string | null>(null)

  const months = periods.slice(0, SHOWN).reverse()
  if (months.length < 2) {
    return <p className="hint">Dès ton deuxième mois, tu verras ici si tu dépenses plus ou moins qu’avant, au total et par catégorie.</p>
  }

  const budgetById = new Map(s.budgets.map(b => [b.id, b]))
  const shownIds = new Set(months.map(p => p.id))
  const cats = new Map<string, { key: string; budget: Budget; total: number }>()
  const spent = new Map<string, number>()
  for (const e of s.expenses) {
    if (!shownIds.has(e.period_id)) continue
    const b = budgetById.get(e.budget_id)
    const key = catKey(b)
    if (b) {
      const seen = cats.get(key)
      // Le nom et l'emoji les plus récents
      cats.set(key, { key, budget: seen && seen.budget.created_at > b.created_at ? seen.budget : b, total: (seen?.total ?? 0) + net(e) })
    }
    if (!cat || cat === key) spent.set(e.period_id, (spent.get(e.period_id) ?? 0) + net(e))
  }
  const valueOf = (p: Period) => spent.get(p.id) ?? 0

  // Un mois en cours n'est pas complet : il ne compte pas dans la moyenne
  const done = months.filter(p => p.closed_at)
  const average = done.length > 1 ? Math.round(done.reduce((a, p) => a + valueOf(p), 0) / done.length) : null
  const max = Math.max(...months.map(valueOf), 1)
  const height = (v: number) => (v / max) * BAR_MAX

  const current = months.find(p => p.id === picked) ?? months[months.length - 1]
  const value = valueOf(current)
  const gap = average === null ? null : value - average
  const chosen = cat ? cats.get(cat)?.budget : undefined
  const note = !current.closed_at
    ? `${current.label} n’est pas terminé${average !== null && value < average ? ` : encore ${euros(average - value)} avant d’atteindre ta moyenne` : average !== null && value > average ? ` et dépasse déjà ta moyenne de ${euros(value - average)}` : ''}.`
    : gap === null
      ? 'Touche un mois pour voir son total exact.'
      : gap === 0
        ? 'Pile dans ta moyenne.'
        : `${euros(Math.abs(gap))} de ${gap > 0 ? 'plus' : 'moins'} que ta moyenne.`

  return (
    <>
      <div className="chip-row" role="group" aria-label="Catégorie">
        <button type="button" className={`chip${cat ? '' : ' on'}`} aria-pressed={!cat} onClick={() => setCat(null)}>
          Tout
        </button>
        {[...cats.values()].sort((a, b) => b.total - a.total).map(c => (
          <button type="button" key={c.key} className={`chip${cat === c.key ? ' on' : ''}`} aria-pressed={cat === c.key} onClick={() => setCat(c.key)}>
            {c.budget.emoji} {c.budget.name}
          </button>
        ))}
      </div>
      <div className="readout">
        <div className="readout-values">
          <div>
            <span className="readout-k"><span className="readout-key" /><span>{current.label}</span></span>
            <span className="readout-v">{euros(value)}</span>
          </div>
          {average !== null && (
            <div>
              <span className="readout-k"><span className="readout-key is-dashed" /><span>Moyenne</span></span>
              <span className="readout-v">{euros(average)}</span>
            </div>
          )}
        </div>
        <p className="readout-note">{note}</p>
      </div>
      <div className="months" role="group" aria-label={`Dépenses par mois${chosen ? `, ${chosen.name}` : ''}`}>
        {months.map(p => (
          <button
            type="button"
            key={p.id}
            className={`month${p.id === current.id ? ' on' : ''}`}
            aria-pressed={p.id === current.id}
            aria-label={`${p.label} : ${euros(valueOf(p))}${p.closed_at ? '' : ', en cours'}`}
            onClick={() => setPicked(p.id)}
          >
            <span className="month-plot">
              <span className="month-v">{eurosRound(valueOf(p))}</span>
              <span className="month-bar" style={{ height: height(valueOf(p)) }} />
            </span>
            <span className="month-name">{p.closed_at ? shortLabel(p.label) : 'en cours'}</span>
          </button>
        ))}
        {average !== null && <span className="months-avg" style={{ top: 149 - height(average) }} aria-hidden="true" />}
      </div>
    </>
  )
}
