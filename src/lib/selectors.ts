import type { DataState } from './store'
import type { Budget, Expense, Period } from './types'

/** Identifiant de la "catégorie" virtuelle : l'argent de la paie pas encore réparti */
export const UNALLOCATED = '__non_reparti'

/** Couleurs du graphique de répartition */
export const COLORS = [
  '#4C82FF', '#3DD59B', '#E5C07B', '#9B7BFF', '#FF7A8A', '#2EC4D6',
  '#F28FCE', '#F6A647', '#7FB8FF', '#A6E36B', '#C6A2FF', '#FFB38A',
]

type Ordered = { position: number; created_at: string }
export const byPosition = (a: Ordered, b: Ordered) => a.position - b.position || a.created_at.localeCompare(b.created_at)

export const byStartDesc = (a: Period, b: Period) =>
  b.start_date.localeCompare(a.start_date) || b.created_at.localeCompare(a.created_at)

export const byDateDesc = (a: Expense, b: Expense) =>
  b.spent_on.localeCompare(a.spent_on) || b.created_at.localeCompare(a.created_at)

/** Ce qu'une dépense coûte vraiment : le montant moins ce qu'on lui a déjà remboursé */
export const net = (e: Expense) => e.amount - (e.refunded_on && e.refund_amount ? Math.min(e.refund_amount, e.amount) : 0)

export const currentPeriod = (periods: Period[]) => periods.filter(p => !p.closed_at).sort(byStartDesc)[0] ?? null

export const incomesOf = (s: Pick<DataState, 'incomes'>, periodId: string) =>
  s.incomes
    .filter(i => i.period_id === periodId)
    .sort((a, b) => a.received_on.localeCompare(b.received_on) || a.created_at.localeCompare(b.created_at))

/** Une petite icône selon le nom de la source */
export function incomeEmoji(label: string) {
  const l = label.toLocaleLowerCase('fr')
  if (l.includes('salaire') || l.includes('paie')) return '💼'
  if (l.includes('prime')) return '✨'
  if (l.includes('apl') || l.includes('caf')) return '🏠'
  return '💶'
}

export interface Summary {
  budgets: Budget[]
  spentMap: Map<string, number>
  income: number
  allocated: number
  spent: number
  remaining: number
  unallocated: number
}

export function summary(s: Pick<DataState, 'budgets' | 'expenses' | 'incomes'>, period: Period): Summary {
  const income = s.incomes.reduce((a, i) => (i.period_id === period.id ? a + i.amount : a), 0)
  const budgets = s.budgets.filter(b => b.period_id === period.id).sort(byPosition)
  const spentMap = new Map<string, number>()
  let spent = 0
  for (const e of s.expenses) {
    if (e.period_id !== period.id) continue
    const n = net(e)
    spentMap.set(e.budget_id, (spentMap.get(e.budget_id) ?? 0) + n)
    spent += n
  }
  const allocated = budgets.reduce((a, b) => a + b.amount, 0)
  return { budgets, spentMap, income, allocated, spent, remaining: income - spent, unallocated: income - allocated }
}

export const leftOf = (sum: Summary, b: Budget) => b.amount - (sum.spentMap.get(b.id) ?? 0)

export function goalSaved(s: Pick<DataState, 'goal_moves' | 'expenses'>, goalId: string) {
  const moves = s.goal_moves.filter(m => m.goal_id === goalId).reduce((a, m) => a + m.amount, 0)
  const fromExpenses = s.expenses.filter(e => e.goal_id === goalId).reduce((a, e) => a + net(e), 0)
  return moves + fromExpenses
}

export const pendingRefunds = (s: Pick<DataState, 'expenses'>) =>
  s.expenses.filter(e => e.refund_amount && !e.refunded_on)

export const activeCategories = (s: Pick<DataState, 'categories'>) =>
  s.categories.filter(c => !c.archived).sort(byPosition)
