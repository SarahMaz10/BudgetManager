import { Copy, Pencil, Trash } from 'lucide-react'
import { SwipeRow } from './SwipeRow'
import { Amount, MethodIcon } from './ui'
import { useData } from '../lib/store'
import { openSheet } from '../lib/ui'
import { removeExpense, repeatExpense } from '../lib/actions'
import { dayMonth, eurosShort } from '../lib/format'
import type { Expense } from '../lib/types'

/** Une dépense ; glisser vers la gauche pour la modifier, la refaire aujourd'hui ou la supprimer */
export function ExpenseRow({ expense: e, showCategory }: { expense: Expense; showCategory?: boolean }) {
  const b = useData(s => s.budgets.find(x => x.id === e.budget_id))
  const edit = () => openSheet({ type: 'expense', expenseId: e.id })
  const title = e.note || b?.name || 'Dépense'
  const sub = [
    e.payment_method,
    showCategory && b && e.note ? b.name : null,
    showCategory ? null : dayMonth(e.spent_on),
    e.recurring_id ? 'Récurrente' : null,
  ].filter(Boolean).join(' · ')

  return (
    <SwipeRow
      actions={[
        { label: 'Modifier', Icon: Pencil, tone: 'blue', onClick: edit },
        { label: 'Répéter', Icon: Copy, tone: 'violet', onClick: () => void repeatExpense(e) },
        { label: 'Supprimer', Icon: Trash, tone: 'red', onClick: () => void removeExpense(e) },
      ]}
    >
      <button type="button" className="list-row" onClick={edit}>
        <span className="row-tile">{b?.emoji ?? '💸'}</span>
        <span className="row-main">
          <span className="row-title">{title}</span>
          {sub && (
            <span className="row-meta">
              <MethodIcon method={e.payment_method} />
              <span>{sub}</span>
            </span>
          )}
          {e.refund_amount ? (
            <span className={`badge ${e.refunded_on ? 'badge-ok' : 'badge-warn'}`}>
              {e.refunded_on
                ? `${eurosShort(e.refund_amount)} remboursés`
                : `${eurosShort(e.refund_amount)} à rembourser${e.refund_from ? ` · ${e.refund_from}` : ''}`}
            </span>
          ) : null}
        </span>
        <Amount cents={e.amount} sign="−" tone="out" />
      </button>
    </SwipeRow>
  )
}
