import { useData } from '../lib/store'
import { openSheet } from '../lib/ui'
import { dayMonth, euros, eurosShort } from '../lib/format'
import type { Expense } from '../lib/types'

export function ExpenseRow({ expense: e, showCategory }: { expense: Expense; showCategory?: boolean }) {
  const b = useData(s => s.budgets.find(x => x.id === e.budget_id))
  const title = e.note || b?.name || 'Dépense'
  const sub = [
    showCategory && b && e.note ? b.name : null,
    showCategory ? null : dayMonth(e.spent_on),
    e.payment_method,
    e.recurring_id ? 'Récurrente' : null,
  ].filter(Boolean).join(' · ')

  return (
    <button type="button" className="list-row" onClick={() => openSheet({ type: 'expense', expenseId: e.id })}>
      <span className="row-emoji">{b?.emoji ?? '💸'}</span>
      <span className="row-main">
        <span className="row-title">{title}</span>
        {sub && <span className="row-sub">{sub}</span>}
        {e.refund_amount ? (
          <span className={`badge ${e.refunded_on ? 'badge-ok' : 'badge-warn'}`}>
            {e.refunded_on
              ? `${eurosShort(e.refund_amount)} remboursés`
              : `${eurosShort(e.refund_amount)} à rembourser${e.refund_from ? ` · ${e.refund_from}` : ''}`}
          </span>
        ) : null}
      </span>
      <span className="row-amount">−{euros(e.amount)}</span>
    </button>
  )
}
