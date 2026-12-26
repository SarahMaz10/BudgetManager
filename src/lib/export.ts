import type { DataState } from './store'
import { TABLES } from './store'
import { byDateDesc, net } from './selectors'
import { todayISO } from './format'

/** Sur iPhone : ouvre le menu Partager (Enregistrer dans Fichiers, AirDrop…). Sinon : téléchargement. */
export async function shareFile(filename: string, content: string, mime: string) {
  const file = new File([content], filename, { type: mime })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename })
      return
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

const num = (cents: number) => (cents / 100).toFixed(2).replace('.', ',')
const cell = (v: string) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)

/** Toutes les dépenses, au format CSV lisible par Excel en français */
export function expensesCsv(s: DataState) {
  const periodLabel = new Map(s.periods.map(p => [p.id, p.label]))
  const budget = new Map(s.budgets.map(b => [b.id, b]))
  const lines = [['Date', 'Mois', 'Catégorie', 'Montant (€)', 'Coût réel (€)', 'Description', 'Paiement', 'À rembourser (€)', 'Par', 'Remboursé le']]
  for (const e of [...s.expenses].sort(byDateDesc)) {
    const b = budget.get(e.budget_id)
    lines.push([
      e.spent_on,
      periodLabel.get(e.period_id) ?? '',
      b ? b.name : '',
      num(e.amount),
      num(net(e)),
      e.note ?? '',
      e.payment_method ?? '',
      e.refund_amount ? num(e.refund_amount) : '',
      e.refund_from ?? '',
      e.refunded_on ?? '',
    ])
  }
  return '﻿' + lines.map(l => l.map(cell).join(';')).join('\r\n')
}

/** Sauvegarde complète, montants en euros */
export function backupJson(s: DataState) {
  const data: Record<string, unknown> = { settings: s.settings }
  for (const t of TABLES) data[t] = s[t]
  return JSON.stringify({ app: 'secret', version: 1, exported_on: todayISO(), amounts_in: 'centimes', data }, null, 2)
}
