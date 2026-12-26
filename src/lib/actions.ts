// Actions rapides : lignes de l'historique (glisser vers la gauche) et ordre des catégories
import { deleteRow, insertRow, moveBudget, savePositions, useData } from './store'
import { attempt, openSheet, toast } from './ui'
import { currentPeriod, leftOf, summary } from './selectors'
import { euros, todayISO } from './format'
import type { Budget, Expense, GoalMove, Income, NewRow, Rows, Table, Transfer } from './types'

/** Supprime une ligne, avec "Annuler" dans le message pour la recréer */
async function removeWithUndo<T extends Table>(table: T, row: Rows[T], text: string) {
  const ok = await attempt(() => deleteRow(table, row.id))
  if (!ok) return
  const copy: Record<string, unknown> = { ...row }
  delete copy.id
  delete copy.created_at
  toast(text, { undo: () => void attempt(() => insertRow(table, copy as NewRow<T>)) })
}

export const removeExpense = (e: Expense) => removeWithUndo('expenses', e, `Dépense de ${euros(e.amount)} supprimée`)
export const removeIncome = (i: Income) => removeWithUndo('incomes', i, `${i.label} retiré`)
export const removeGoalMove = (m: GoalMove) => removeWithUndo('goal_moves', m, 'Mouvement d’épargne supprimé')

/**
 * Refait la même dépense aujourd'hui, dans la même catégorie du mois en cours.
 * Si ça dépasse ou si la catégorie n'existe plus, ouvre le panneau de dépense déjà rempli
 * (il propose alors de prendre l'argent ailleurs).
 */
export async function repeatExpense(e: Expense) {
  const s = useData.getState()
  const period = currentPeriod(s.periods)
  if (!period) return openSheet({ type: 'newMonth' })
  const sum = summary(s, period)
  const source = s.budgets.find(b => b.id === e.budget_id)
  const budget =
    source?.period_id === period.id
      ? source
      : sum.budgets.find(b => source?.category_id != null && b.category_id === source.category_id)

  if (!budget || leftOf(sum, budget) < e.amount) {
    return openSheet({
      type: 'expense',
      preset: { amount: e.amount, budgetId: budget?.id, note: e.note ?? undefined, method: e.payment_method },
    })
  }

  let created: Expense | undefined
  const ok = await attempt(async () => {
    created = await insertRow('expenses', {
      period_id: period.id,
      budget_id: budget.id,
      amount: e.amount,
      spent_on: todayISO(),
      note: e.note,
      payment_method: e.payment_method,
      goal_id: e.goal_id,
    })
  })
  if (ok && created) {
    const id = created.id
    toast(`Refaite aujourd’hui · ${euros(e.amount)} · ${budget.emoji} ${budget.name}`, {
      undo: () => void attempt(() => deleteRow('expenses', id)),
    })
  }
}

/** Remet l'argent déplacé dans sa catégorie d'origine et efface le déplacement de l'historique */
export async function cancelTransfer(t: Transfer) {
  const s = useData.getState()
  const from = s.budgets.find(b => b.id === t.from_budget)
  const to = s.budgets.find(b => b.id === t.to_budget)
  if (!from || !to) return toast('Une des deux catégories n’existe plus.', { kind: 'error' })
  if (to.amount < t.amount) {
    return toast(`${to.name} n’a plus ${euros(t.amount)} prévus : impossible d’annuler.`, { kind: 'error' })
  }
  const ok = await attempt(async () => {
    await moveBudget(to.id, from.id, t.amount)
    const reverse = useData
      .getState()
      .transfers.filter(x => x.id !== t.id && x.from_budget === to.id && x.to_budget === from.id && x.amount === t.amount)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
    await deleteRow('transfers', t.id)
    if (reverse) await deleteRow('transfers', reverse.id)
  })
  if (ok) toast(`${euros(t.amount)} remis dans ${from.emoji} ${from.name}`)
}

/**
 * Range les catégories de base dans l'ordre donné, et celles du mois en cours de la même façon.
 * Dans le mois, une catégorie ponctuelle garde sa place ; les mois passés ne bougent pas.
 */
export function reorderCategories(ids: string[]) {
  const s = useData.getState()
  const rank = new Map(ids.map((id, i) => [id, i]))
  const period = currentPeriod(s.periods)
  const month = period ? summary(s, period).budgets : []
  const rankOf = (b: Budget) => (b.category_id ? rank.get(b.category_id) : undefined)
  const sorted = month.filter(b => rankOf(b) !== undefined).sort((a, b) => (rankOf(a) ?? 0) - (rankOf(b) ?? 0))
  let next = 0
  const reordered = month.map(b => (rankOf(b) === undefined ? b : sorted[next++]))
  return savePositions([
    ...ids.map((id, position) => ({ table: 'categories' as const, id, position })),
    ...reordered.map((b, position) => ({ table: 'budgets' as const, id: b.id, position })),
  ])
}
