// Tous les montants sont en centimes côté appli (entiers), en euros côté base.

export interface Settings {
  user_id: string
  display_name: string
  low_threshold: number
}

export interface Category {
  id: string
  name: string
  emoji: string
  /** N'est plus utilisé (anciens objectifs d'épargne) */
  is_savings: boolean
  position: number
  archived: boolean
  created_at: string
}

export interface Period {
  id: string
  label: string
  start_date: string
  closed_at: string | null
  created_at: string
}

/** Une source de revenu du mois (salaire, prime d'activité, APL…) ; le revenu du mois est leur somme */
export interface Income {
  id: string
  period_id: string
  label: string
  amount: number
  received_on: string
  created_at: string
}

export interface Budget {
  id: string
  period_id: string
  category_id: string | null
  name: string
  emoji: string
  amount: number
  position: number
  /** Description libre ; absente tant que la base n'a pas été mise à jour */
  note?: string | null
  created_at: string
}

export interface Expense {
  id: string
  period_id: string
  budget_id: string
  amount: number
  spent_on: string
  note: string | null
  payment_method: string | null
  /** N'est plus utilisé (anciens objectifs d'épargne) */
  goal_id: string | null
  recurring_id: string | null
  refund_amount: number | null
  refund_from: string | null
  refunded_on: string | null
  created_at: string
}

/** Anciens objectifs d'épargne : on n'en crée plus, mais on garde ceux d'avant pour l'historique et la sauvegarde */
export interface Goal {
  id: string
  name: string
  emoji: string
  target: number | null
  deadline: string | null
  archived: boolean
  position: number
  created_at: string
}

export interface GoalMove {
  id: string
  goal_id: string
  period_id: string | null
  amount: number
  moved_on: string
  note: string | null
  created_at: string
}

export interface Recurring {
  id: string
  category_id: string
  name: string
  amount: number
  payment_method: string | null
  active: boolean
  created_at: string
}

export interface Shortcut {
  id: string
  category_id: string
  label: string
  emoji: string
  amount: number
  payment_method: string | null
  position: number
  created_at: string
}

export interface Transfer {
  id: string
  period_id: string
  from_budget: string
  to_budget: string
  amount: number
  created_at: string
}

export interface Todo {
  id: string
  name: string
  done: boolean
  position: number
  /** La catégorie du mois ; vide pour les lignes d'avant la v1.8 */
  budget_id?: string | null
  /** La dépense créée en cochant la ligne */
  expense_id?: string | null
  created_at: string
}

export interface Rows {
  categories: Category
  periods: Period
  incomes: Income
  budgets: Budget
  expenses: Expense
  goals: Goal
  goal_moves: GoalMove
  recurring: Recurring
  shortcuts: Shortcut
  transfers: Transfer
  todos: Todo
}

export type Table = keyof Rows
export type NewRow<T extends Table> = Omit<Partial<Rows[T]>, 'id' | 'created_at'>
