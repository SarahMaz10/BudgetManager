import { useState } from 'react'
import { Minus, Pencil, Plus } from 'lucide-react'
import { Sheet } from '../components/Sheet'
import { Bar } from '../components/Bar'
import { ConfirmButton, MoneyInput, NameWithEmoji } from '../components/ui'
import { deleteRow, insertRow, updateRow, useData } from '../lib/store'
import { attempt, closeSheet, toast } from '../lib/ui'
import { currentPeriod, goalSaved, net } from '../lib/selectors'
import { dayMonth, euros, monthYear, monthsUntil, parseEuros, toInput, todayISO } from '../lib/format'
import type { Goal } from '../lib/types'

export function GoalSheet({ goalId }: { goalId?: string }) {
  const goal = useData(s => (goalId ? s.goals.find(g => g.id === goalId) : undefined))
  if (goalId && !goal) {
    return (
      <Sheet title="Objectif" onClose={closeSheet}>
        <p className="muted">Cet objectif n’existe plus.</p>
      </Sheet>
    )
  }
  return goal ? <GoalDetail goal={goal} /> : <GoalForm />
}

function GoalForm({ goal, onDone }: { goal?: Goal; onDone?: () => void }) {
  const count = useData(s => s.goals.length)
  const [emoji, setEmoji] = useState(goal?.emoji ?? '✈️')
  const [name, setName] = useState(goal?.name ?? '')
  const [target, setTarget] = useState(toInput(goal?.target))
  const [deadline, setDeadline] = useState(goal?.deadline ?? '')
  const [busy, setBusy] = useState(false)

  async function save() {
    if (!name.trim()) return
    const row = { name: name.trim(), emoji, target: parseEuros(target) || null, deadline: deadline || null }
    setBusy(true)
    const ok = await attempt(() => (goal ? updateRow('goals', goal.id, row) : insertRow('goals', { ...row, position: count })))
    setBusy(false)
    if (!ok) return
    toast(goal ? 'Objectif modifié' : 'Objectif créé')
    if (onDone) onDone()
    else closeSheet()
  }

  const form = (
    <div className="stack">
      <NameWithEmoji emoji={emoji} name={name} onEmoji={setEmoji} onName={setName} placeholder="ex. Voyage au Japon" />
      <div className="grid-2">
        <label className="field-label">
          Objectif
          <MoneyInput value={target} onChange={setTarget} placeholder="facultatif" label="Montant visé" />
        </label>
        <label className="field-label">
          Pour quand ?
          <input className="field" type="date" value={deadline} onChange={e => setDeadline(e.target.value)} />
        </label>
      </div>
    </div>
  )

  if (goal) {
    return (
      <div className="stack card-inset">
        {form}
        <div className="grid-2">
          <button type="button" className="btn btn-ghost" onClick={onDone}>Annuler</button>
          <button type="button" className="btn btn-primary" disabled={busy || !name.trim()} onClick={() => void save()}>Enregistrer</button>
        </div>
      </div>
    )
  }
  return (
    <Sheet
      title="Nouvel objectif"
      onClose={closeSheet}
      footer={
        <button type="button" className="btn btn-primary" disabled={busy || !name.trim()} onClick={() => void save()}>
          Créer l’objectif
        </button>
      }
    >
      {form}
    </Sheet>
  )
}

function GoalDetail({ goal }: { goal: Goal }) {
  const s = useData()
  const saved = goalSaved(s, goal.id)
  const [editing, setEditing] = useState(false)
  const [mode, setMode] = useState<'add' | 'take' | null>(null)
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const history = [
    ...s.goal_moves.filter(m => m.goal_id === goal.id).map(m => ({ id: m.id, date: m.moved_on, amount: m.amount, label: m.note || (m.amount > 0 ? 'Ajout' : 'Retrait') })),
    ...s.expenses.filter(e => e.goal_id === goal.id).map(e => ({ id: e.id, date: e.spent_on, amount: net(e), label: e.note || 'Versement du mois' })),
  ].sort((a, b) => b.date.localeCompare(a.date))

  const left = goal.target ? goal.target - saved : 0
  const perMonth = goal.target && goal.deadline && left > 0 ? Math.ceil(left / monthsUntil(goal.deadline)) : 0

  async function moveMoney() {
    const cents = parseEuros(amount)
    if (!cents || !mode) return
    const signed = mode === 'add' ? cents : -cents
    setBusy(true)
    const ok = await attempt(() =>
      insertRow('goal_moves', {
        goal_id: goal.id,
        period_id: currentPeriod(s.periods)?.id ?? null,
        amount: signed,
        moved_on: todayISO(),
        note: note.trim() || null,
      }),
    )
    setBusy(false)
    if (ok) {
      toast(mode === 'add' ? `${euros(cents)} mis de côté` : `${euros(cents)} retirés`)
      setMode(null)
      setAmount('')
      setNote('')
    }
  }

  async function remove() {
    const ok = await attempt(() => deleteRow('goals', goal.id))
    if (ok) {
      toast('Objectif supprimé')
      closeSheet()
    }
  }

  return (
    <Sheet title={`${goal.emoji} ${goal.name}`} onClose={closeSheet}>
      <div className="goal-hero">
        <span className="stat-k">Mis de côté</span>
        <span className="goal-amount">{euros(saved)}</span>
        {goal.target ? <span className="muted">sur {euros(goal.target)}</span> : null}
      </div>
      {goal.target ? <Bar spent={saved} total={goal.target} tone="goal" /> : null}
      {goal.deadline && (
        <p className="hint">
          Pour {monthYear(goal.deadline)}
          {perMonth ? ` · environ ${euros(perMonth)} par mois` : ''}
        </p>
      )}

      {mode ? (
        <div className="stack card-inset">
          <p className="label">{mode === 'add' ? 'Ajouter' : 'Retirer'}</p>
          <MoneyInput value={amount} onChange={setAmount} autoFocus label="Montant" />
          <input className="field" value={note} onChange={e => setNote(e.target.value)} placeholder="Note (facultatif)" aria-label="Note" />
          <div className="grid-2">
            <button type="button" className="btn btn-ghost" onClick={() => setMode(null)}>Annuler</button>
            <button type="button" className="btn btn-primary" disabled={busy || !parseEuros(amount)} onClick={() => void moveMoney()}>Valider</button>
          </div>
        </div>
      ) : (
        <div className="grid-2">
          <button type="button" className="btn btn-secondary" onClick={() => setMode('add')}><Plus size={16} /> Ajouter</button>
          <button type="button" className="btn btn-secondary" onClick={() => setMode('take')}><Minus size={16} /> Retirer</button>
        </div>
      )}

      {editing ? (
        <GoalForm goal={goal} onDone={() => setEditing(false)} />
      ) : (
        <button type="button" className="link-btn" onClick={() => setEditing(true)}>
          <Pencil size={14} /> Modifier l’objectif
        </button>
      )}

      <h3 className="sub-title">Historique</h3>
      {history.length ? (
        <div className="list">
          {history.map(h => (
            <div className="list-row static" key={h.id}>
              <span className="row-main">
                <span className="row-title">{h.label}</span>
                <span className="row-sub">{dayMonth(h.date)}</span>
              </span>
              <span className={`row-amount ${h.amount > 0 ? 'text-ok' : 'text-over'}`}>
                {h.amount > 0 ? '+' : '−'}
                {euros(Math.abs(h.amount))}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="hint">Rien pour l’instant. Le reste de fin de mois et les dépenses dans ta catégorie épargne peuvent alimenter cet objectif.</p>
      )}

      <div className="stack-sm">
        <button type="button" className="btn btn-ghost" onClick={() => void attempt(() => updateRow('goals', goal.id, { archived: !goal.archived }))}>
          {goal.archived ? 'Réafficher cet objectif' : 'Objectif atteint : le ranger'}
        </button>
        <ConfirmButton label="Supprimer l’objectif" confirmLabel="Touche encore : l’historique sera perdu" onConfirm={() => void remove()} />
      </div>
    </Sheet>
  )
}
