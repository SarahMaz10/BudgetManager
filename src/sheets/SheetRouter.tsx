import type { Sheet } from '../lib/ui'
import { ExpenseSheet } from './ExpenseSheet'
import { AddBudgetSheet, BudgetSheet, MonthOrderSheet, MoveSheet } from './BudgetSheets'
import { NewMonthSheet } from './NewMonthSheet'
import { IncomesSheet } from './IncomesSheet'
import { ChangePinSheet, RecoveryCodeSheet } from './AccountSheets'
import { GoalSheet } from './GoalSheet'
import {
  CategoriesSheet, CategorySheet, RecurringListSheet, RecurringSheet, RefundsSheet, ShortcutListSheet, ShortcutSheet,
} from './ManageSheets'

export function SheetRouter({ sheet }: { sheet: Sheet }) {
  switch (sheet.type) {
    case 'expense': return <ExpenseSheet expenseId={sheet.expenseId} preset={sheet.preset} />
    case 'budget': return <BudgetSheet budgetId={sheet.budgetId} />
    case 'move': return <MoveSheet fromId={sheet.fromId} toId={sheet.toId} />
    case 'addBudget': return <AddBudgetSheet />
    case 'monthOrder': return <MonthOrderSheet />
    case 'newMonth': return <NewMonthSheet />
    case 'incomes': return <IncomesSheet incomeId={sheet.incomeId} />
    case 'goal': return <GoalSheet goalId={sheet.goalId} />
    case 'categories': return <CategoriesSheet />
    case 'category': return <CategorySheet categoryId={sheet.categoryId} />
    case 'recurringList': return <RecurringListSheet />
    case 'recurring': return <RecurringSheet recurringId={sheet.recurringId} />
    case 'shortcutList': return <ShortcutListSheet />
    case 'shortcut': return <ShortcutSheet shortcutId={sheet.shortcutId} />
    case 'refunds': return <RefundsSheet />
    case 'changePin': return <ChangePinSheet />
    case 'recoveryCode': return <RecoveryCodeSheet />
  }
}
