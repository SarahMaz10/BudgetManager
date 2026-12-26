import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeftRight, Pencil, Plus } from 'lucide-react'
import { Sheet } from '../components/Sheet'
import { Bar } from '../components/Bar'
import { ExpenseRow } from '../components/ExpenseRow'
import { SortableList } from '../components/SortableList'
import { CategoryTodos } from '../components/Todos'
import { ConfirmButton, MoneyInput, NameWithEmoji, RowToggle, Tiles, type TileItem } from '../components/ui'
import { deleteRow, insertRow, moveBudget, saveOrder, updateRow, useData } from '../lib/store'
import { attempt, closeSheet, openSheet, toast } from '../lib/ui'
import { activeCategories, byDateDesc, currentPeriod, leftOf, summary, UNALLOCATED, type Summary } from '../lib/selectors'
import { dayMonth, euros, eurosShort, parseEuros, toInput } from '../lib/format'
import type { Budget, Period } from '../lib/types'

/* ---------- Détail d'une catégorie du mois ---------- */

export function BudgetSheet({ budgetId }: { budgetId: string }) {
  const budget = useData(s => s.budgets.find(b => b.id === budgetId))
  if (!budget) {
    return (
      <Sheet title="Catégorie" onClose={closeSheet}>
        <p className="muted">Cette catégorie n’existe plus.</p>
      </Sheet>
    )
  }
  return <BudgetDetail budget={budget} />
}

/** Description libre de la catégorie : s'enregistre en quittant le champ ou en fermant le panneau */
function BudgetNote({ budget: b }: { budget: Budget }) {
  const [note, setNote] = useState(b.note ?? '')
  const draft = useRef(note)
  const saved = useRef(note)

  const save = useCallback(async () => {
    const next = draft.current.trim()
    const before = saved.current
    // Rien à faire si le texte n'a pas changé, ou si la catégorie vient d'être retirée du mois
    if (next === before || !useData.getState().budgets.some(x => x.id === b.id)) return
    saved.current = next
    const ok = await attempt(() => updateRow('budgets', b.id, { note: next || null }))
    if (ok) toast(next ? 'Description enregistrée' : 'Description effacée')
    else saved.current = before
  }, [b.id])

  // Sur iPhone, toucher la croix ne fait pas toujours quitter le champ
  useEffect(() => () => void save(), [save])

  return (
    <textarea
      className="field field-note"
      rows={2}
      aria-label="Description de la catégorie"
      placeholder="Ajouter une description…"
      value={note}
      onChange={e => {
        draft.current = e.target.value
        setNote(e.target.value)
      }}
      onBlur={() => void save()}
    />
  )
}

function BudgetDetail({ budget: b }: { budget: Budget }) {
  const s = useData()
  const period = s.periods.find(p => p.id === b.period_id)
  const sum = period ? summary(s, period) : null
  const spent = sum?.spentMap.get(b.id) ?? 0
  const left = b.amount - spent
  const isCurrent = Boolean(period && !period.closed_at)

  const [amount, setAmount] = useState(toInput(b.amount))
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(b.name)
  const [emoji, setEmoji] = useState(b.emoji)
  const [applyToBase, setApplyToBase] = useState(true)
  const [busy, setBusy] = useState(false)

  const expenses = s.expenses.filter(e => e.budget_id === b.id).sort(byDateDesc)
  const moves = s.transfers
    .filter(t => t.from_budget === b.id || t.to_budget === b.id)
    .sort((x, y) => y.created_at.localeCompare(x.created_at))
  const labelOf = (id: string) => {
    const o = s.budgets.find(x => x.id === id)
    return o ? `${o.emoji} ${o.name}` : 'une catégorie retirée'
  }
  const amountCents = parseEuros(amount)
  const amountChanged = amountCents !== null && amountCents !== b.amount

  async function saveAmount() {
    if (amountCents === null) return
    setBusy(true)
    const ok = await attempt(() => updateRow('budgets', b.id, { amount: amountCents }))
    setBusy(false)
    if (ok) toast(`Budget ${b.name} : ${euros(amountCents)}`)
  }

  async function saveIdentity() {
    if (!name.trim()) return
    const patch = { name: name.trim(), emoji }
    const ok = await attempt(async () => {
      await updateRow('budgets', b.id, patch)
      if (applyToBase && b.category_id) await updateRow('categories', b.category_id, patch)
    })
    if (ok) setRenaming(false)
  }

  async function removeFromMonth() {
    const ok = await attempt(() => deleteRow('budgets', b.id))
    if (ok) {
      toast(`${b.name} retirée de ce mois`)
      closeSheet()
    }
  }

  return (
    <Sheet title={`${b.emoji} ${b.name}`} onClose={closeSheet}>
      {renaming ? (
        <div className="stack card-inset">
          <NameWithEmoji emoji={emoji} name={name} onEmoji={setEmoji} onName={setName} />
          {b.category_id && (
            <RowToggle label="Aussi pour les prochains mois" checked={applyToBase} onChange={setApplyToBase} />
          )}
          <div className="grid-2">
            <button type="button" className="btn btn-ghost" onClick={() => setRenaming(false)}>Annuler</button>
            <button type="button" className="btn btn-primary" onClick={() => void saveIdentity()}>Enregistrer</button>
          </div>
        </div>
      ) : (
        <button type="button" className="link-btn" onClick={() => setRenaming(true)}>
          <Pencil size={14} /> Renommer ou changer l’icône
        </button>
      )}

      <BudgetNote budget={b} />

      <div className="stats">
        <div>
          <span className="stat-k">Dépensé</span>
          <span className="stat-v">{euros(spent)}</span>
        </div>
        <div>
          <span className="stat-k">Prévu</span>
          <span className="stat-v">{euros(b.amount)}</span>
        </div>
        <div>
          <span className="stat-k">{left >= 0 ? 'Reste' : 'Dépassé de'}</span>
          <span className={`stat-v ${left < 0 ? 'text-over' : 'text-ok'}`}>{euros(Math.abs(left))}</span>
        </div>
      </div>
      <Bar spent={spent} total={b.amount} />

      <CategoryTodos budget={b} left={left} locked={!isCurrent} />

      {isCurrent && sum && (
        <>
          <div className="field-label">
            Montant prévu
            <div className="inline">
              <MoneyInput value={amount} onChange={setAmount} label="Montant prévu" />
              <button type="button" className="btn btn-secondary btn-sm" disabled={!amountChanged || busy} onClick={() => void saveAmount()}>
                Enregistrer
              </button>
            </div>
          </div>
          <p className="hint">
            {sum.unallocated >= 0
              ? `Pas encore réparti ce mois-ci : ${euros(sum.unallocated)}`
              : `Tu as réparti ${euros(-sum.unallocated)} de plus que ta paie.`}
          </p>
          <div className="grid-2">
            <button type="button" className="btn btn-secondary" onClick={() => openSheet({ type: 'expense', preset: { budgetId: b.id } })}>
              <Plus size={16} /> Dépense
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => openSheet(left > 0 ? { type: 'move', fromId: b.id } : { type: 'move', toId: b.id })}
            >
              <ArrowLeftRight size={16} /> Déplacer
            </button>
          </div>
        </>
      )}

      <h3 className="sub-title">
        Dépenses <span className="muted">{expenses.length}</span>
      </h3>
      {expenses.length ? (
        <div className="list">
          {expenses.map(e => <ExpenseRow key={e.id} expense={e} />)}
        </div>
      ) : (
        <p className="hint">Aucune dépense pour l’instant.</p>
      )}

      {moves.length > 0 && (
        <>
          <h3 className="sub-title">Argent déplacé</h3>
          <div className="list">
            {moves.map(t => {
              const incoming = t.to_budget === b.id
              return (
                <div className="list-row static" key={t.id}>
                  <span className="row-emoji">{incoming ? '↘' : '↗'}</span>
                  <span className="row-main">
                    <span className="row-title">{incoming ? `Depuis ${labelOf(t.from_budget)}` : `Vers ${labelOf(t.to_budget)}`}</span>
                    <span className="row-sub">{dayMonth(t.created_at)}</span>
                  </span>
                  <span className={`row-amount${incoming ? ' text-ok' : ''}`}>
                    {incoming ? '+' : '−'}
                    {euros(t.amount)}
                  </span>
                </div>
              )
            })}
          </div>
        </>
      )}

      {isCurrent &&
        (expenses.length === 0 ? (
          <ConfirmButton label="Retirer cette catégorie du mois" confirmLabel="Touche encore pour la retirer" onConfirm={() => void removeFromMonth()} />
        ) : (
          <p className="hint center">Pour retirer cette catégorie du mois, déplace ou supprime d’abord ses dépenses.</p>
        ))}
    </Sheet>
  )
}

/* ---------- Déplacer de l'argent ---------- */

export function MoveSheet({ fromId, toId }: { fromId?: string; toId?: string }) {
  const period = useData(s => currentPeriod(s.periods))
  if (!period) {
    return (
      <Sheet title="Déplacer de l’argent" onClose={closeSheet}>
        <p className="muted">Commence d’abord un mois.</p>
      </Sheet>
    )
  }
  return <MoveForm period={period} fromId={fromId} toId={toId} />
}

interface Pot {
  id: string
  emoji: string
  name: string
  avail: number
  planned: number
}

function pots(sum: Summary): Pot[] {
  return [
    { id: UNALLOCATED, emoji: '💰', name: 'Non réparti', avail: sum.unallocated, planned: Math.max(0, sum.unallocated) },
    ...sum.budgets.map(b => ({ id: b.id, emoji: b.emoji, name: b.name, avail: leftOf(sum, b), planned: b.amount })),
  ]
}

function MoveForm({ period, fromId, toId }: { period: Period; fromId?: string; toId?: string }) {
  const s = useData()
  const sum = summary(s, period)
  const all = pots(sum)
  const availOf = (id: string) => all.find(p => p.id === id)?.avail ?? 0

  const [from, setFrom] = useState(fromId ?? '')
  const [to, setTo] = useState(toId ?? '')
  const [amount, setAmount] = useState(() => (fromId ? toInput(Math.max(0, availOf(fromId))) : ''))
  const [busy, setBusy] = useState(false)

  const cents = parseEuros(amount) ?? 0
  const src = all.find(p => p.id === from)
  const dst = all.find(p => p.id === to)

  const problem =
    !src || !dst || !cents
      ? null
      : cents > src.planned
        ? src.id === UNALLOCATED
          ? `Il n’y a que ${euros(src.planned)} pas encore répartis.`
          : `${src.emoji} ${src.name} n’a que ${euros(src.planned)} de prévu.`
        : null
  const warning =
    src && src.id !== UNALLOCATED && !problem && cents > src.avail
      ? `${src.emoji} ${src.name} sera dépassée de ${euros(cents - Math.max(0, src.avail))}.`
      : null
  const canMove = Boolean(src && dst && cents > 0 && !problem && from !== to)

  const tile = (p: Pot): TileItem => ({
    id: p.id,
    emoji: p.emoji,
    name: p.name,
    sub: p.id === UNALLOCATED ? eurosShort(Math.max(0, p.avail)) : p.avail >= 0 ? `reste ${eurosShort(p.avail)}` : `${eurosShort(-p.avail)} de trop`,
    tone: p.avail < 0 ? 'over' : undefined,
  })

  function pickFrom(id: string) {
    setFrom(id)
    if (to === id) setTo('')
    setAmount(toInput(Math.max(0, availOf(id))))
  }

  async function move() {
    if (!src || !dst || !canMove) return
    setBusy(true)
    const ok = await attempt(async () => {
      if (src.id === UNALLOCATED) {
        const b = sum.budgets.find(x => x.id === dst.id)
        if (b) await updateRow('budgets', b.id, { amount: b.amount + cents })
      } else if (dst.id === UNALLOCATED) {
        const b = sum.budgets.find(x => x.id === src.id)
        if (b) await updateRow('budgets', b.id, { amount: b.amount - cents })
      } else {
        await moveBudget(src.id, dst.id, cents)
      }
    })
    setBusy(false)
    if (ok) {
      toast(`${euros(cents)} déplacés vers ${dst.emoji} ${dst.name}`)
      closeSheet()
    }
  }

  return (
    <Sheet
      title="Déplacer de l’argent"
      onClose={closeSheet}
      footer={
        <button type="button" className="btn btn-primary" disabled={!canMove || busy} onClick={() => void move()}>
          {canMove ? `Déplacer ${euros(cents)}` : 'Déplacer'}
        </button>
      }
    >
      <p className="label">Prendre sur</p>
      <Tiles items={all.filter(p => p.id !== UNALLOCATED || sum.unallocated > 0).map(tile)} value={from} onPick={pickFrom} />
      <p className="label">Combien ?</p>
      <MoneyInput value={amount} onChange={setAmount} label="Montant à déplacer" />
      <p className="label">Mettre dans</p>
      <Tiles items={all.filter(p => p.id !== from).map(tile)} value={to} onPick={setTo} />
      {problem && <p className="form-error">{problem}</p>}
      {warning && <p className="hint text-warn">{warning}</p>}
    </Sheet>
  )
}

/* ---------- Ajouter une catégorie au mois en cours ---------- */

export function AddBudgetSheet() {
  const period = useData(s => currentPeriod(s.periods))
  if (!period) {
    return (
      <Sheet title="Ajouter une catégorie" onClose={closeSheet}>
        <p className="muted">Commence d’abord un mois.</p>
      </Sheet>
    )
  }
  return <AddBudgetForm period={period} />
}

const NEW = '__nouvelle'

function AddBudgetForm({ period }: { period: Period }) {
  const s = useData()
  const sum = summary(s, period)
  const used = new Set(sum.budgets.map(b => b.category_id))
  const available = activeCategories(s).filter(c => !used.has(c.id))

  const [choice, setChoice] = useState(available[0]?.id ?? NEW)
  const [emoji, setEmoji] = useState('🎁')
  const [name, setName] = useState('')
  const [keep, setKeep] = useState(false)
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const cents = parseEuros(amount) ?? 0
  const picked = available.find(c => c.id === choice)
  const canSave = choice === NEW ? name.trim().length > 0 : Boolean(picked)

  async function save() {
    if (!canSave) return
    setBusy(true)
    const position = sum.budgets.reduce((m, b) => Math.max(m, b.position), -1) + 1
    const ok = await attempt(async () => {
      let categoryId: string | null = picked?.id ?? null
      let label = picked ? { name: picked.name, emoji: picked.emoji } : { name: name.trim(), emoji }
      if (choice === NEW && keep) {
        const cat = await insertRow('categories', { ...label, position: s.categories.length })
        categoryId = cat.id
        label = { name: cat.name, emoji: cat.emoji }
      }
      await insertRow('budgets', { period_id: period.id, category_id: categoryId, ...label, amount: cents, position, ...(note.trim() && { note: note.trim() }) })
    })
    setBusy(false)
    if (ok) {
      toast('Catégorie ajoutée à ce mois')
      closeSheet()
    }
  }

  return (
    <Sheet
      title="Ajouter une catégorie"
      onClose={closeSheet}
      footer={
        <button type="button" className="btn btn-primary" disabled={!canSave || busy} onClick={() => void save()}>
          Ajouter
        </button>
      }
    >
      <Tiles
        items={[
          ...available.map(c => ({ id: c.id, emoji: c.emoji, name: c.name })),
          { id: NEW, emoji: '✨', name: 'Nouvelle', sub: 'juste pour ce mois' },
        ]}
        value={choice}
        onPick={setChoice}
      />
      {choice === NEW && (
        <div className="stack">
          <NameWithEmoji emoji={emoji} name={name} onEmoji={setEmoji} onName={setName} placeholder="ex. Anniversaire maman" />
          <RowToggle label="La garder pour les prochains mois" checked={keep} onChange={setKeep} />
        </div>
      )}
      <p className="label">Budget pour ce mois</p>
      <MoneyInput value={amount} onChange={setAmount} label="Budget" />
      <p className="hint">Pas encore réparti : {euros(Math.max(0, sum.unallocated))}</p>
      <input
        className="field field-note"
        aria-label="Description (facultatif)"
        placeholder="Description (facultatif)"
        enterKeyHint="done"
        autoComplete="off"
        value={note}
        onChange={e => setNote(e.target.value)}
        onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </Sheet>
  )
}

/* ---------- Ordre des catégories du mois ---------- */

/** L'ordre de ce mois seulement : les catégories de base et les autres mois gardent le leur */
export function MonthOrderSheet() {
  const s = useData()
  const period = currentPeriod(s.periods)
  const budgets = period ? summary(s, period).budgets : []
  return (
    <Sheet
      title="Ordre des catégories"
      onClose={closeSheet}
      footer={
        <button type="button" className="btn btn-primary" onClick={closeSheet}>
          Terminé
        </button>
      }
    >
      <p className="hint">
        Glisse une catégorie plus haut ou plus bas. Ça ne change que {period ? period.label : 'ce mois'} : le mois prochain, tes catégories de base reviennent dans leur ordre habituel.
      </p>
      <SortableList items={budgets} onReorder={ids => void attempt(() => saveOrder('budgets', ids))}>
        {b => (
          <span className="row-hit">
            <span className="row-emoji">{b.emoji}</span>
            <span className="row-main">
              <span className="row-title">{b.name}</span>
              {!b.category_id && <span className="row-sub">Juste ce mois</span>}
            </span>
          </span>
        )}
      </SortableList>
    </Sheet>
  )
}
