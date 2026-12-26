import { create } from 'zustand'
import { getPrefs, setPrefs } from './prefs'

export interface ExpensePreset {
  amount?: number
  budgetId?: string
  note?: string
  method?: string | null
  date?: string
}

export type Sheet =
  | { type: 'expense'; expenseId?: string; preset?: ExpensePreset }
  | { type: 'budget'; budgetId: string }
  | { type: 'move'; fromId?: string; toId?: string }
  | { type: 'addBudget' }
  | { type: 'monthOrder' }
  | { type: 'newMonth' }
  | { type: 'incomes'; incomeId?: string }
  | { type: 'categories' }
  | { type: 'category'; categoryId?: string }
  | { type: 'recurringList' }
  | { type: 'recurring'; recurringId?: string }
  | { type: 'shortcutList' }
  | { type: 'shortcut'; shortcutId?: string }
  | { type: 'refunds' }
  | { type: 'todos'; add?: boolean }
  | { type: 'changePin' }
  | { type: 'recoveryCode' }

export type Tab = 'home' | 'expenses' | 'charts' | 'more'

interface Toast {
  id: number
  text: string
  undo?: () => void
  kind?: 'error'
}

interface UiState {
  tab: Tab
  stack: Sheet[]
  toast: Toast | null
  todosOnHome: boolean
}

export const useUi = create<UiState>(() => ({
  tab: 'home', stack: [], toast: null, todosOnHome: getPrefs().todosOnHome ?? true,
}))

export function showTodosOnHome(todosOnHome: boolean) {
  setPrefs({ todosOnHome })
  useUi.setState({ todosOnHome })
}

export const setTab = (tab: Tab) => {
  useUi.setState({ tab })
  window.scrollTo({ top: 0 })
}
export const openSheet = (sheet: Sheet) => useUi.setState(u => ({ stack: [...u.stack, sheet] }))
export const closeSheet = () => useUi.setState(u => ({ stack: u.stack.slice(0, -1) }))
export const closeAllSheets = () => useUi.setState({ stack: [] })

let toastId = 0
let toastTimer: ReturnType<typeof setTimeout> | undefined

export function toast(text: string, opts: { undo?: () => void; kind?: 'error' } = {}) {
  const t: Toast = { id: ++toastId, text, ...opts }
  clearTimeout(toastTimer)
  useUi.setState({ toast: t })
  toastTimer = setTimeout(
    () => useUi.setState(u => (u.toast?.id === t.id ? { toast: null } : {})),
    opts.undo ? 5000 : opts.kind === 'error' ? 4500 : 2600,
  )
}

export const dismissToast = () => useUi.setState({ toast: null })

function errorText(e: unknown) {
  const msg = (e as { message?: string })?.message ?? ''
  if (/fetch|network|load failed/i.test(msg)) return 'Pas de connexion. Réessaie dans un instant.'
  // Une table ou une colonne récente manque dans la base
  if (/schema cache|relation .* does not exist/i.test(msg)) return 'Ta base Supabase doit être mise à jour : relance schema.sql.'
  return msg ? `Ça n’a pas marché : ${msg}` : 'Ça n’a pas marché. Réessaie.'
}

/** Lance une action vers la base ; en cas d'échec affiche l'erreur et renvoie false */
export async function attempt(fn: () => Promise<unknown>): Promise<boolean> {
  try {
    await fn()
    return true
  } catch (e) {
    console.error(e)
    toast(errorText(e), { kind: 'error' })
    return false
  }
}
