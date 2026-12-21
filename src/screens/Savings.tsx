import { useState } from 'react'
import { ChevronRight, Plus } from 'lucide-react'
import { Bar } from '../components/Bar'
import { useData } from '../lib/store'
import { openSheet } from '../lib/ui'
import { byPosition, goalSaved } from '../lib/selectors'
import { euros, eurosShort, monthYear, monthsUntil } from '../lib/format'
import type { Goal } from '../lib/types'

export function Savings() {
  const s = useData()
  const [showArchived, setShowArchived] = useState(false)
  const goals = s.goals.filter(g => !g.archived).sort(byPosition)
  const archived = s.goals.filter(g => g.archived).sort(byPosition)
  const total = s.goals.reduce((a, g) => a + goalSaved(s, g.id), 0)

  return (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">Épargne</p>
          <h1 className="page-title">Mes objectifs</h1>
        </div>
      </header>

      <section className="hero hero-green">
        <p className="hero-k">Total mis de côté</p>
        <p className="hero-amount">{euros(total)}</p>
        <p className="hero-sub">Le reste de chaque fin de mois peut aller dans un objectif.</p>
      </section>

      <div className="goals">
        {goals.map(g => (
          <GoalCard key={g.id} goal={g} saved={goalSaved(s, g.id)} />
        ))}
      </div>

      <button type="button" className="ghost-btn" onClick={() => openSheet({ type: 'goal' })}>
        <Plus size={16} /> Nouvel objectif
      </button>

      {archived.length > 0 && (
        <section className="block">
          <button type="button" className="link-btn" onClick={() => setShowArchived(v => !v)}>
            {showArchived ? 'Masquer' : 'Voir'} les objectifs rangés ({archived.length})
          </button>
          {showArchived && (
            <div className="goals">
              {archived.map(g => (
                <GoalCard key={g.id} goal={g} saved={goalSaved(s, g.id)} />
              ))}
            </div>
          )}
        </section>
      )}
    </>
  )
}

function GoalCard({ goal: g, saved }: { goal: Goal; saved: number }) {
  const left = g.target ? g.target - saved : 0
  const perMonth = g.target && g.deadline && left > 0 ? Math.ceil(left / monthsUntil(g.deadline)) : 0
  return (
    <button type="button" className={`goal${g.archived ? ' dim' : ''}`} onClick={() => openSheet({ type: 'goal', goalId: g.id })}>
      <span className="goal-top">
        <span className="cat-emoji">{g.emoji}</span>
        <span className="goal-name">
          {g.name}
          {g.deadline && <span className="row-sub">pour {monthYear(g.deadline)}</span>}
        </span>
        <span className="goal-saved">{eurosShort(saved)}</span>
        <ChevronRight size={16} className="muted" />
      </span>
      {g.target ? <Bar spent={saved} total={g.target} tone="goal" /> : null}
      {g.target ? (
        <span className="goal-foot">
          {left > 0 ? `Encore ${euros(left)}` : 'Objectif atteint 🎉'}
          {perMonth ? ` · ${euros(perMonth)} par mois` : ''}
        </span>
      ) : null}
    </button>
  )
}
