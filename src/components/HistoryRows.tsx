import { ArrowLeftRight, Pencil, Trash, Undo2 } from 'lucide-react'
import { SwipeRow } from './SwipeRow'
import { Amount } from './ui'
import { useData } from '../lib/store'
import { openSheet } from '../lib/ui'
import { cancelTransfer, removeGoalMove, removeIncome } from '../lib/actions'
import { currentPeriod, incomeEmoji } from '../lib/selectors'
import type { GoalMove, Income, Transfer } from '../lib/types'

export function IncomeRow({ income: i }: { income: Income }) {
  const period = useData(s => s.periods.find(p => p.id === i.period_id))
  const edit = () => openSheet({ type: 'incomes', incomeId: i.id })
  return (
    <SwipeRow
      actions={[
        { label: 'Modifier', Icon: Pencil, tone: 'blue', onClick: edit },
        { label: 'Supprimer', Icon: Trash, tone: 'red', onClick: () => void removeIncome(i) },
      ]}
    >
      <button type="button" className="list-row" onClick={edit}>
        <span className="row-tile">{incomeEmoji(i.label)}</span>
        <span className="row-main">
          <span className="row-title">{i.label}</span>
          <span className="row-meta">
            <span>Revenu{period ? ` · ${period.label}` : ''}</span>
          </span>
        </span>
        <Amount cents={i.amount} sign="+" tone="in" />
      </button>
    </SwipeRow>
  )
}

/** Argent déplacé d'une catégorie à une autre ; annulable tant que le mois est en cours */
export function TransferRow({ transfer: t }: { transfer: Transfer }) {
  const from = useData(s => s.budgets.find(b => b.id === t.from_budget))
  const to = useData(s => s.budgets.find(b => b.id === t.to_budget))
  const isCurrent = useData(s => currentPeriod(s.periods)?.id === t.period_id)
  const name = (b: typeof from) => (b ? `${b.emoji} ${b.name}` : 'Catégorie retirée')
  return (
    <SwipeRow actions={isCurrent ? [{ label: 'Annuler', Icon: Undo2, tone: 'gold', onClick: () => void cancelTransfer(t) }] : []}>
      <button
        type="button"
        className="list-row"
        disabled={!to}
        onClick={() => to && openSheet({ type: 'budget', budgetId: to.id })}
      >
        <span className="row-tile is-move">
          <ArrowLeftRight size={20} />
        </span>
        <span className="row-main">
          <span className="row-title">{name(to)}</span>
          <span className="row-meta">
            <span>Depuis {name(from)}</span>
          </span>
        </span>
        <Amount cents={t.amount} tone="move" />
      </button>
    </SwipeRow>
  )
}

/** Argent mis de côté sur un objectif (ou retiré) */
export function GoalMoveRow({ move: m }: { move: GoalMove }) {
  const goal = useData(s => s.goals.find(g => g.id === m.goal_id))
  return (
    <SwipeRow actions={[{ label: 'Supprimer', Icon: Trash, tone: 'red', onClick: () => void removeGoalMove(m) }]}>
      <button
        type="button"
        className="list-row"
        disabled={!goal}
        onClick={() => goal && openSheet({ type: 'goal', goalId: goal.id })}
      >
        <span className="row-tile">{goal?.emoji ?? '🐷'}</span>
        <span className="row-main">
          <span className="row-title">{m.amount > 0 ? `Vers ${goal?.name ?? 'un objectif'}` : `Pris sur ${goal?.name ?? 'un objectif'}`}</span>
          <span className="row-meta">
            <span>{m.note || 'Épargne'}</span>
          </span>
        </span>
        <Amount cents={m.amount} sign={m.amount > 0 ? '+' : '−'} tone="move" />
      </button>
    </SwipeRow>
  )
}
