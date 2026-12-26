// Actions rapides des lignes de l'historique (glisser vers la gauche)
import { deleteRow, insertRow, moveBudget, updateNow, useData } from './store'
import { getPrefs } from './prefs'
import { attempt, openSheet, toast } from './ui'
import { currentPeriod, leftOf, summary } from './selectors'
import { euros, todayISO } from './format'
import type { Expense, GoalMove, Income, NewRow, Rows, Table, Todo, Transfer } from './types'

/** Supprime une ligne, avec "Annuler" dans le message pour la recréer */
async function removeWithUndo<T extends Table>(table: T, row: Rows[T], text: string) {
  const ok = await attempt(() => deleteRow(table, row.id))
  if (!ok) return
  const copy: Record<string, unknown> = { ...row }
  delete copy.id
  delete copy.created_at
  toast(text, { undo: () => void attempt(() => insertRow(table, copy as NewRow<T>)) })
}

/** Relie une dépense à la ligne « à faire » qui l'a créée, et coche la ligne ; en cas d'échec, retire la dépense */
export async function linkTodo(todoId: string, expenseId: string) {
  try {
    await updateNow('todos', todoId, { done: true, expense_id: expenseId })
  } catch (e) {
    await deleteRow('expenses', expenseId)
    throw e
  }
}

/** Supprime une dépense ; si elle venait d'une ligne « à faire », la ligne redevient à faire */
export async function deleteExpense(id: string) {
  const todo = useData.getState().todos.find(t => t.expense_id === id)
  await deleteRow('expenses', id)
  if (todo) await updateNow('todos', todo.id, { done: false })
}

async function removeExpenseWithUndo(e: Expense, text: string) {
  const todo = useData.getState().todos.find(t => t.expense_id === e.id)
  if (!(await attempt(() => deleteExpense(e.id)))) return
  const { id: _, created_at: __, ...copy } = e
  toast(text, {
    undo: () => void attempt(async () => {
      const again = await insertRow('expenses', copy)
      if (todo && useData.getState().todos.some(t => t.id === todo.id)) await linkTodo(todo.id, again.id)
    }),
  })
}

export const removeExpense = (e: Expense) => removeExpenseWithUndo(e, `Dépense de ${euros(e.amount)} supprimée`)

/** Coche une ligne « à faire » : ce qu'on a dépensé s'ajoute à sa catégorie (0 : rien à ajouter) */
export async function completeTodo(t: Todo, cents: number) {
  const b = useData.getState().budgets.find(x => x.id === t.budget_id)
  if (!b) return
  if (!cents) return void (await attempt(() => updateNow('todos', t.id, { done: true })))
  await attempt(async () => {
    const e = await insertRow('expenses', {
      period_id: b.period_id,
      budget_id: b.id,
      amount: cents,
      spent_on: todayISO(),
      note: t.name,
      payment_method: getPrefs().lastMethod ?? 'Carte',
    })
    await linkTodo(t.id, e.id)
    toast(`${euros(cents)} · ${b.emoji} ${b.name}`, { undo: () => void attempt(() => deleteExpense(e.id)) })
  })
}

/** Décoche une ligne ; la dépense qu'elle avait créée est retirée */
export async function reopenTodo(t: Todo) {
  const e = useData.getState().expenses.find(x => x.id === t.expense_id)
  if (e) return removeExpenseWithUndo(e, `Décochée · dépense de ${euros(e.amount)} retirée`)
  await attempt(() => updateNow('todos', t.id, { done: false }))
}
export const removeIncome = (i: Income) => removeWithUndo('incomes', i, `${i.label} retiré`)
export const removeTodo = (t: Todo) => removeWithUndo('todos', t, `« ${t.name} » supprimée`)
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
