import { useState } from 'react'
import { ChevronDown, TriangleExclamationPoint } from 'lucide-react'
import { Sheet } from '../components/Sheet'
import { Chips, ConfirmButton, MoneyInput, RowToggle, Tiles, type TileItem } from '../components/ui'
import { deleteRow, insertRow, moveBudget, updateRow, useData } from '../lib/store'
import { attempt, closeSheet, toast, type ExpensePreset } from '../lib/ui'
import { byPosition, currentPeriod, leftOf, net, summary, UNALLOCATED } from '../lib/selectors'
import { dayMonth, euros, eurosShort, parseEuros, toInput, todayISO } from '../lib/format'
import { getPrefs, setPrefs } from '../lib/prefs'
import { PAYMENT_METHODS } from '../lib/defaults'
import type { Expense, Period } from '../lib/types'

export function ExpenseSheet({ expenseId, preset }: { expenseId?: string; preset?: ExpensePreset }) {
  const s = useData()
  const editing = expenseId ? s.expenses.find(e => e.id === expenseId) : undefined
  const period = editing ? s.periods.find(p => p.id === editing.period_id) : currentPeriod(s.periods)
  if (!period || (expenseId && !editing)) {
    return (
      <Sheet title="Dépense" onClose={closeSheet}>
        <p className="muted">Cette dépense n’existe plus.</p>
      </Sheet>
    )
  }
  return <ExpenseForm period={period} editing={editing} preset={preset} />
}

function ExpenseForm({ period, editing, preset }: { period: Period; editing?: Expense; preset?: ExpensePreset }) {
  const s = useData()
  const sum = summary(s, period)
  const prefs = getPrefs()
  const firstBudget =
    editing?.budget_id ??
    preset?.budgetId ??
    sum.budgets.find(b => b.category_id && b.category_id === prefs.lastCategory)?.id ??
    sum.budgets[0]?.id ??
    ''

  const [amount, setAmount] = useState(toInput(editing?.amount ?? preset?.amount))
  const [budgetId, setBudgetId] = useState(firstBudget)
  const [date, setDate] = useState(editing?.spent_on ?? preset?.date ?? todayISO())
  const [note, setNote] = useState(editing?.note ?? preset?.note ?? '')
  const [method, setMethod] = useState(editing?.payment_method ?? preset?.method ?? prefs.lastMethod ?? 'Carte')
  const [details, setDetails] = useState(
    Boolean(editing && (editing.note || editing.refund_amount || editing.spent_on !== todayISO())) || date !== todayISO(),
  )
  const [refundOn, setRefundOn] = useState(Boolean(editing?.refund_amount))
  const [refundAmount, setRefundAmount] = useState(toInput(editing?.refund_amount))
  const [refundFrom, setRefundFrom] = useState(editing?.refund_from ?? '')
  const [goalId, setGoalId] = useState<string | null>(editing?.goal_id ?? null)
  const [step, setStep] = useState<'form' | 'over'>('form')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const cents = parseEuros(amount) ?? 0
  const refundCents = refundOn ? Math.min(parseEuros(refundAmount) ?? cents, cents) : 0
  const budget = sum.budgets.find(b => b.id === budgetId)
  const category = budget?.category_id ? s.categories.find(c => c.id === budget.category_id) : undefined
  const isSavings = Boolean(category?.is_savings)
  const goals = s.goals.filter(g => !g.archived).sort(byPosition)

  // Ce qui reste dans une catégorie, sans compter la dépense qu'on est en train de modifier
  const leftFor = (id: string) => {
    const b = sum.budgets.find(x => x.id === id)
    if (!b) return 0
    return leftOf(sum, b) + (editing && editing.budget_id === id ? net(editing) : 0)
  }
  const left = budget ? leftFor(budget.id) : 0
  const weight = cents - (refundOn && editing?.refunded_on ? refundCents : 0)
  const overflow = weight - Math.max(0, left)

  const tiles: TileItem[] = sum.budgets.map(b => {
    const l = leftFor(b.id)
    return { id: b.id, emoji: b.emoji, name: b.name, sub: l >= 0 ? `reste ${eurosShort(l)}` : `${eurosShort(-l)} de trop`, tone: l < 0 ? 'over' : undefined }
  })

  async function save(force = false) {
    if (!cents) return setError('Indique un montant.')
    if (!budget) return setError('Choisis une catégorie.')
    if (!force && overflow > 0) return setStep('over')
    const row = {
      period_id: period.id,
      budget_id: budget.id,
      amount: cents,
      spent_on: date,
      note: note.trim() || null,
      payment_method: method || null,
      goal_id: isSavings ? goalId : null,
      refund_amount: refundOn ? refundCents || cents : null,
      refund_from: refundOn ? refundFrom.trim() || null : null,
      refunded_on: refundOn ? (editing?.refunded_on ?? null) : null,
    }
    setBusy(true)
    const ok = await attempt(async () => {
      if (editing) {
        await updateRow('expenses', editing.id, row)
        toast('Dépense modifiée')
      } else {
        const created = await insertRow('expenses', row)
        setPrefs({ lastCategory: budget.category_id ?? undefined, lastMethod: method })
        toast(`${euros(cents)} · ${budget.emoji} ${budget.name}`, {
          undo: () => void attempt(() => deleteRow('expenses', created.id)),
        })
      }
    })
    setBusy(false)
    if (ok) closeSheet()
  }

  // Couvre le dépassement en prenant l'argent ailleurs, puis enregistre la dépense
  async function cover(sourceId: string) {
    if (!budget) return
    setBusy(true)
    const ok = await attempt(async () => {
      if (sourceId === UNALLOCATED) await updateRow('budgets', budget.id, { amount: budget.amount + overflow })
      else await moveBudget(sourceId, budget.id, overflow)
    })
    setBusy(false)
    if (ok) await save(true)
  }

  async function remove() {
    if (!editing) return
    const ok = await attempt(() => deleteRow('expenses', editing.id))
    if (ok) {
      toast('Dépense supprimée')
      closeSheet()
    }
  }

  if (step === 'over' && budget) {
    const sources: TileItem[] = [
      ...(sum.unallocated >= overflow
        ? [{ id: UNALLOCATED, emoji: '💰', name: 'Non réparti', sub: `${eurosShort(sum.unallocated)} dispo` }]
        : []),
      ...sum.budgets
        .filter(b => b.id !== budget.id && leftFor(b.id) >= overflow)
        .map(b => ({ id: b.id, emoji: b.emoji, name: b.name, sub: `reste ${eurosShort(leftFor(b.id))}` })),
    ]
    return (
      <Sheet
        title="Ça dépasse"
        onClose={closeSheet}
        footer={
          <div className="foot-stack">
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => save(true)}>
              Valider quand même
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setStep('form')}>
              Modifier la dépense
            </button>
          </div>
        }
      >
        <div className="over-head">
          <span className="over-icon"><TriangleExclamationPoint size={24} /></span>
          <p className="over-title">
            {euros(cents)} dans {budget.emoji} {budget.name}
          </p>
          <p className="muted">
            {left > 0 ? `Il reste ${euros(left)} dans cette catégorie.` : 'Cette catégorie est déjà vide.'} La dépense la dépasse de{' '}
            <strong className="text-over">{euros(overflow)}</strong>.
          </p>
        </div>
        {sources.length > 0 ? (
          <>
            <p className="label">Prendre {euros(overflow)} sur</p>
            <Tiles items={sources} onPick={id => void cover(id)} />
          </>
        ) : (
          <p className="hint">Aucune autre catégorie n’a assez d’argent pour couvrir {euros(overflow)}.</p>
        )}
      </Sheet>
    )
  }

  return (
    <Sheet
      title={editing ? 'Modifier la dépense' : 'Nouvelle dépense'}
      onClose={closeSheet}
      footer={
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>
          {editing ? 'Enregistrer' : cents ? `Ajouter ${euros(cents)}` : 'Ajouter'}
        </button>
      }
    >
      <MoneyInput big value={amount} onChange={v => { setAmount(v); setError('') }} autoFocus={!editing} />

      <p className="label">Catégorie</p>
      {tiles.length ? (
        <Tiles items={tiles} value={budgetId} onPick={id => { setBudgetId(id); setError('') }} />
      ) : (
        <p className="hint">Ajoute d’abord une catégorie à ce mois.</p>
      )}

      {isSavings && goals.length > 0 && (
        <>
          <p className="label">Pour quel objectif ?</p>
          <Chips
            options={[{ value: '', label: 'Aucun' }, ...goals.map(g => ({ value: g.id, label: `${g.emoji} ${g.name}` }))]}
            value={goalId ?? ''}
            onChange={v => setGoalId(v || null)}
          />
        </>
      )}

      <button type="button" className="disclose" onClick={() => setDetails(d => !d)} aria-expanded={details}>
        Date, note, paiement, remboursement
        <ChevronDown size={16} className={details ? 'rot' : ''} />
      </button>

      {details && (
        <div className="stack">
          <label className="field-label">
            Note
            <input className="field" value={note} onChange={e => setNote(e.target.value)} placeholder="ex. Courses de la semaine" />
          </label>
          <label className="field-label">
            Date
            <input className="field" type="date" value={date} onChange={e => setDate(e.target.value || todayISO())} />
          </label>
          <div>
            <p className="label">Moyen de paiement</p>
            <Chips options={PAYMENT_METHODS.map(m => ({ value: m, label: m }))} value={method} onChange={setMethod} />
          </div>
          <RowToggle label="Quelqu’un doit me rembourser" checked={refundOn} onChange={setRefundOn} />
          {refundOn && (
            <div className="grid-2">
              <label className="field-label">
                Combien
                <MoneyInput value={refundAmount} onChange={setRefundAmount} placeholder={toInput(cents) || '0'} label="Montant à rembourser" />
              </label>
              <label className="field-label">
                Qui ?
                <input className="field" value={refundFrom} onChange={e => setRefundFrom(e.target.value)} placeholder="Prénom" />
              </label>
            </div>
          )}
          {editing?.refunded_on && <p className="hint">Remboursé le {dayMonth(editing.refunded_on)}.</p>}
        </div>
      )}

      {error && <p className="form-error">{error}</p>}

      {editing && (
        <ConfirmButton label="Supprimer cette dépense" confirmLabel="Touche encore pour supprimer" onConfirm={() => void remove()} />
      )}
    </Sheet>
  )
}
