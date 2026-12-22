import { useState } from 'react'
import { ChevronRight, Plus } from 'lucide-react'
import { Sheet } from '../components/Sheet'
import { ConfirmButton, MoneyInput } from '../components/ui'
import { deleteRow, insertRow, updateRow, useData } from '../lib/store'
import { attempt, closeSheet, openSheet, toast } from '../lib/ui'
import { currentPeriod, incomeEmoji, incomesOf, summary, UNALLOCATED } from '../lib/selectors'
import { dayMonth, euros, parseEuros, toInput, todayISO } from '../lib/format'
import { INCOME_SOURCES } from '../lib/defaults'
import type { Income, Period } from '../lib/types'

/** Boutons "+ Salaire", "+ Prime d'activité"… pour les sources pas encore présentes, et "+ Autre" */
export function IncomeSourceChips({ present, onAdd }: { present: string[]; onAdd: (label: string) => void }) {
  const taken = new Set(present.map(l => l.trim().toLocaleLowerCase('fr')))
  return (
    <div className="chips">
      {INCOME_SOURCES.filter(l => !taken.has(l.toLocaleLowerCase('fr'))).map(l => (
        <button type="button" key={l} className="chip chip-add" onClick={() => onAdd(l)}>
          <Plus size={14} /> {l}
        </button>
      ))}
      <button type="button" className="chip chip-add" onClick={() => onAdd('')}>
        <Plus size={14} /> Autre
      </button>
    </div>
  )
}

export function IncomesSheet({ incomeId }: { incomeId?: string }) {
  // Depuis l'historique, on ouvre le mois du revenu touché
  const period = useData(s => {
    const income = incomeId ? s.incomes.find(i => i.id === incomeId) : undefined
    return income ? (s.periods.find(p => p.id === income.period_id) ?? null) : currentPeriod(s.periods)
  })
  if (!period) {
    return (
      <Sheet title="Revenus du mois" onClose={closeSheet}>
        <p className="muted">Commence d’abord un mois.</p>
      </Sheet>
    )
  }
  return <IncomesForm period={period} incomeId={incomeId} />
}

function IncomesForm({ period, incomeId }: { period: Period; incomeId?: string }) {
  const s = useData()
  const sum = summary(s, period)
  const list = incomesOf(s, period.id)

  // null : rien en cours ; 'new' : nouvelle source ; sinon l'id de la source modifiée
  const start = list.find(i => i.id === incomeId)
  const [editing, setEditing] = useState<string | null>(start?.id ?? null)
  const [label, setLabel] = useState(start?.label ?? '')
  const [amount, setAmount] = useState(toInput(start?.amount))
  const [date, setDate] = useState(start?.received_on ?? todayISO())
  const [busy, setBusy] = useState(false)

  const cents = parseEuros(amount) ?? 0
  const canSave = Boolean(cents && label.trim())
  const editedIncome = list.find(i => i.id === editing)

  function startNew(source: string) {
    setEditing('new')
    setLabel(source)
    setAmount('')
    setDate(todayISO())
  }

  function startEdit(i: Income) {
    setEditing(i.id)
    setLabel(i.label)
    setAmount(toInput(i.amount))
    setDate(i.received_on)
  }

  async function save() {
    if (!canSave || !editing) return
    const row = { label: label.trim(), amount: cents, received_on: date }
    setBusy(true)
    const ok = await attempt(() =>
      editing === 'new' ? insertRow('incomes', { ...row, period_id: period.id }) : updateRow('incomes', editing, row),
    )
    setBusy(false)
    if (ok) {
      toast(editing === 'new' ? `${row.label} : +${euros(cents)}` : 'Revenu modifié')
      setEditing(null)
    }
  }

  async function remove(id: string) {
    const ok = await attempt(() => deleteRow('incomes', id))
    if (ok) {
      toast('Revenu retiré')
      setEditing(null)
    }
  }

  return (
    <Sheet title="Revenus du mois" onClose={closeSheet}>
      <div className="goal-hero">
        <span className="stat-k">{period.label}</span>
        <span className="goal-amount">{euros(sum.income)}</span>
      </div>

      {list.length ? (
        <div className="list">
          {list.map(i => (
            <button
              type="button"
              key={i.id}
              className={`list-row${editing === i.id ? ' is-editing' : ''}`}
              onClick={() => startEdit(i)}
            >
              <span className="row-emoji">{incomeEmoji(i.label)}</span>
              <span className="row-main">
                <span className="row-title">{i.label}</span>
                <span className="row-sub">Reçu le {dayMonth(i.received_on)}</span>
              </span>
              <span className="row-amount text-ok">+{euros(i.amount)}</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="empty-note">Aucun revenu pour ce mois.</p>
      )}

      {editing ? (
        <div className="stack card-inset">
          <p className="label">{editedIncome ? `Modifier ${editedIncome.label}` : 'Nouveau revenu'}</p>
          <label className="field-label">
            Source
            <input
              className="field"
              value={label}
              onChange={e => setLabel(e.target.value)}
              placeholder="ex. Pension, remboursement Sécu…"
              autoFocus={editing === 'new' && !label}
            />
          </label>
          <div className="grid-2">
            <label className="field-label">
              Montant
              <MoneyInput value={amount} onChange={setAmount} autoFocus={editing === 'new' && Boolean(label)} />
            </label>
            <label className="field-label">
              Reçu le
              <input className="field" type="date" value={date} onChange={e => setDate(e.target.value || todayISO())} />
            </label>
          </div>
          <div className="grid-2">
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>Annuler</button>
            <button type="button" className="btn btn-primary" disabled={!canSave || busy} onClick={() => void save()}>
              {editing === 'new' ? 'Ajouter' : 'Enregistrer'}
            </button>
          </div>
          {editedIncome && (
            <ConfirmButton label="Retirer ce revenu" confirmLabel="Touche encore pour le retirer" onConfirm={() => void remove(editedIncome.id)} />
          )}
        </div>
      ) : (
        <>
          <p className="label">Ajouter un revenu</p>
          <IncomeSourceChips present={list.map(i => i.label)} onAdd={startNew} />
        </>
      )}

      {sum.unallocated > 0 && (
        <button type="button" className="hero-note" onClick={() => openSheet({ type: 'move', fromId: UNALLOCATED })}>
          <span>{euros(sum.unallocated)} pas encore répartis</span>
          <span className="hero-note-cta">Répartir <ChevronRight size={14} /></span>
        </button>
      )}
      {sum.unallocated < 0 && (
        <p className="hint text-warn">Tes catégories dépassent tes revenus de {euros(-sum.unallocated)}.</p>
      )}
    </Sheet>
  )
}
