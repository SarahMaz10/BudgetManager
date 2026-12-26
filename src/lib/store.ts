import { create } from 'zustand'
import { backend, type Raw } from './backend'
import type { NewRow, Rows, Settings, Table } from './types'

export const TABLES: Table[] = [
  'categories', 'periods', 'incomes', 'budgets', 'expenses', 'goals', 'goal_moves', 'recurring', 'shortcuts', 'transfers', 'todos',
]

// Colonnes monétaires : euros (numeric) en base, centimes (entiers) dans l'appli
const MONEY: Record<Table | 'settings', string[]> = {
  settings: ['low_threshold'],
  categories: [],
  periods: [],
  incomes: ['amount'],
  budgets: ['amount'],
  expenses: ['amount', 'refund_amount'],
  goals: ['target'],
  goal_moves: ['amount'],
  recurring: ['amount'],
  shortcuts: ['amount'],
  transfers: ['amount'],
  todos: [],
}

type Lists = { [T in Table]: Rows[T][] }
export interface DataState extends Lists {
  ready: boolean
  userId: string | null
  settings: Settings | null
}

const emptyLists: Lists = {
  categories: [], periods: [], incomes: [], budgets: [], expenses: [], goals: [], goal_moves: [], recurring: [], shortcuts: [], transfers: [], todos: [],
}

export const useData = create<DataState>(() => ({ ready: false, userId: null, settings: null, ...emptyLists }))

function fromDb<T>(table: Table | 'settings', row: Raw): T {
  const r: Raw = { ...row }
  for (const f of MONEY[table]) if (r[f] != null) r[f] = Math.round(Number(r[f]) * 100)
  return r as T
}

function toDb(table: Table | 'settings', row: Raw): Raw {
  const r: Raw = { ...row }
  for (const f of MONEY[table]) if (typeof r[f] === 'number') r[f] = (r[f] as number) / 100
  return r
}

async function fetchAll<T extends Table>(table: T): Promise<Rows[T][]> {
  return (await backend.list(table)).map(r => fromDb<Rows[T]>(table, r))
}

export async function loadAll(userId: string) {
  const [settings, lists] = await Promise.all([backend.getSettings(), Promise.all(TABLES.map(t => fetchAll(t)))])
  const next: Raw = {
    ready: true,
    userId,
    settings: settings ? fromDb<Settings>('settings', settings) : null,
  }
  TABLES.forEach((t, i) => { next[t] = lists[i] })
  useData.setState(next as Partial<DataState>)
}

export function resetData() {
  useData.setState({ ready: false, userId: null, settings: null, ...emptyLists })
}

function setList<T extends Table>(table: T, fn: (rows: Rows[T][]) => Rows[T][]) {
  useData.setState(s => ({ [table]: fn(s[table] as Rows[T][]) }) as unknown as Partial<DataState>)
}

export async function insertRows<T extends Table>(table: T, rows: NewRow<T>[]): Promise<Rows[T][]> {
  if (!rows.length) return []
  const data = await backend.insert(table, rows.map(r => toDb(table, r as Raw)))
  const created = data.map(r => fromDb<Rows[T]>(table, r))
  setList(table, list => [...list, ...created])
  return created
}

export async function insertRow<T extends Table>(table: T, row: NewRow<T>): Promise<Rows[T]> {
  return (await insertRows(table, [row]))[0]
}

export async function updateRow<T extends Table>(table: T, id: string, patch: NewRow<T>): Promise<Rows[T]> {
  const row = fromDb<Rows[T]>(table, await backend.update(table, id, toDb(table, patch as Raw)))
  setList(table, list => list.map(r => (r.id === id ? row : r)))
  return row
}

let queue: Promise<unknown> = Promise.resolve()

/** Change une ligne tout de suite à l'écran, puis l'enregistre ; en cas d'échec, remet ce qu'il y avait avant */
export function updateNow<T extends Table>(table: T, id: string, patch: NewRow<T>): Promise<void> {
  const before = (useData.getState()[table] as Rows[T][]).find(r => r.id === id)
  if (!before) return Promise.resolve()
  setList(table, rows => rows.map(r => (r.id === id ? { ...r, ...patch } : r)))
  // L'un après l'autre : cocher puis décocher très vite finit bien décoché
  const run = queue.then(async () => {
    try {
      await backend.update(table, id, toDb(table, patch as Raw))
    } catch (e) {
      const undo = Object.fromEntries(Object.keys(patch).map(k => [k, (before as unknown as Raw)[k]]))
      setList(table, rows => rows.map(r => (r.id === id ? { ...r, ...undo } : r)))
      throw e
    }
  })
  queue = run.catch(() => undefined)
  return run
}

type Ordered = 'categories' | 'budgets' | 'todos'

const orders: Record<Ordered, { saving: Promise<unknown>; version: number }> = {
  categories: { saving: Promise.resolve(), version: 0 },
  budgets: { saving: Promise.resolve(), version: 0 },
  todos: { saving: Promise.resolve(), version: 0 },
}

const place = (table: Ordered, positions: Map<string, number>) =>
  setList(table, rows => rows.map(r => ({ ...r, position: positions.get(r.id) ?? r.position })))

/** Range des lignes dans l'ordre donné, tout de suite à l'écran, puis l'enregistre ; en cas d'échec, remet l'ordre d'avant */
export function saveOrder(table: Ordered, ids: string[]): Promise<void> {
  const order = orders[table]
  const { version } = order
  const before = new Map(useData.getState()[table].map(r => [r.id, r.position]))
  const changed = ids.flatMap((id, position) => (before.has(id) && before.get(id) !== position ? [{ id, position }] : []))
  place(table, new Map(changed.map(c => [c.id, c.position])))
  // Un enregistrement à la fois, pour que deux glissements rapprochés arrivent dans l'ordre
  const run = order.saving.then(async () => {
    if (version !== order.version) return // un enregistrement précédent a échoué : tout a été remis en place
    const results = await Promise.allSettled(changed.map(c => backend.update(table, c.id, { position: c.position })))
    const failed = results.find(r => r.status === 'rejected')
    if (!failed) return
    order.version++
    place(table, before)
    // Une partie a pu passer : on reprend l'ordre de la base si elle répond
    await fetchAll(table).then(rows => setList(table, () => rows), () => undefined)
    throw failed.reason
  })
  order.saving = run.catch(() => undefined)
  return run
}

export async function deleteRow(table: Table, id: string) {
  await backend.remove(table, id)
  // Reproduit localement les "on delete cascade / set null" du schéma
  useData.setState(s => {
    const n: Partial<Lists> = {}
    switch (table) {
      case 'periods':
        n.periods = s.periods.filter(p => p.id !== id)
        n.incomes = s.incomes.filter(i => i.period_id !== id)
        n.budgets = s.budgets.filter(b => b.period_id !== id)
        n.expenses = s.expenses.filter(e => e.period_id !== id)
        n.transfers = s.transfers.filter(t => t.period_id !== id)
        n.goal_moves = s.goal_moves.map(m => (m.period_id === id ? { ...m, period_id: null } : m))
        break
      case 'budgets':
        n.budgets = s.budgets.filter(b => b.id !== id)
        n.expenses = s.expenses.filter(e => e.budget_id !== id)
        n.todos = s.todos.filter(t => t.budget_id !== id)
        n.transfers = s.transfers.filter(t => t.from_budget !== id && t.to_budget !== id)
        break
      case 'expenses':
        n.expenses = s.expenses.filter(e => e.id !== id)
        n.todos = s.todos.map(t => (t.expense_id === id ? { ...t, expense_id: null } : t))
        break
      case 'categories':
        n.categories = s.categories.filter(c => c.id !== id)
        n.budgets = s.budgets.map(b => (b.category_id === id ? { ...b, category_id: null } : b))
        n.recurring = s.recurring.filter(r => r.category_id !== id)
        n.shortcuts = s.shortcuts.filter(r => r.category_id !== id)
        break
      case 'goals':
        n.goals = s.goals.filter(g => g.id !== id)
        n.goal_moves = s.goal_moves.filter(m => m.goal_id !== id)
        n.expenses = s.expenses.map(e => (e.goal_id === id ? { ...e, goal_id: null } : e))
        break
      case 'recurring':
        n.recurring = s.recurring.filter(r => r.id !== id)
        n.expenses = s.expenses.map(e => (e.recurring_id === id ? { ...e, recurring_id: null } : e))
        break
      default:
        ;(n as Raw)[table] = (s[table] as { id: string }[]).filter(r => r.id !== id)
    }
    return n
  })
}

export async function saveSettings(patch: Partial<Omit<Settings, 'user_id'>>) {
  const userId = useData.getState().userId
  const saved = await backend.saveSettings(toDb('settings', { user_id: userId, ...patch }))
  useData.setState({ settings: fromDb<Settings>('settings', saved) })
}

/** Déplace de l'argent d'une catégorie à une autre (même mois), côté base en une seule opération */
export async function moveBudget(fromId: string, toId: string, cents: number) {
  await backend.moveBudget(fromId, toId, cents / 100)
  const [budgets, transfers] = await Promise.all([fetchAll('budgets'), fetchAll('transfers')])
  useData.setState({ budgets, transfers })
}
