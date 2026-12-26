import { useEffect, useRef, useState } from 'react'
import { Check, Plus, Trash } from 'lucide-react'
import { SortableList } from './SortableList'
import { MoneyInput } from './ui'
import { deleteRow, insertRow, insertRows, saveOrder, updateNow, useData } from '../lib/store'
import { attempt, openSheet, toast } from '../lib/ui'
import { completeTodo, removeTodo, reopenTodo } from '../lib/actions'
import { byPosition } from '../lib/selectors'
import { eurosShort, parseEuros } from '../lib/format'
import type { Budget, Todo } from '../lib/types'

/** Le temps de voir la coche avant que la ligne passe dans "Fait" */
const HOLD_MS = 500

async function clearDone(done: Todo[]) {
  const ok = await attempt(async () => { await Promise.all(done.map(t => deleteRow('todos', t.id))) })
  if (!ok) return
  const copies = done.map(({ id: _, created_at: __, ...t }) => t)
  toast(done.length > 1 ? `${done.length} lignes effacées, dépenses gardées` : `« ${done[0].name} » effacée`, {
    undo: () => void attempt(() => insertRows('todos', copies)),
  })
}

/**
 * Liste facultative dans une catégorie du mois. Cocher une ligne demande combien on a dépensé
 * et l'ajoute aux dépenses de la catégorie. `left` : ce qu'il reste dans la catégorie.
 */
export function CategoryTodos({ budget: b, left, locked }: { budget: Budget; left: number; locked: boolean }) {
  const todos = useData(s => s.todos)
  const expenses = useData(s => s.expenses)
  const [adding, setAdding] = useState(false)
  const [text, setText] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [asking, setAsking] = useState<string | null>(null)
  /** Lignes qu'on vient de cocher : elles gardent leur place un instant */
  const [held, setHeld] = useState<string[]>([])
  const timers = useRef<number[]>([])
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => () => timers.current.forEach(t => clearTimeout(t)), [])

  const all = todos.filter(t => t.budget_id === b.id).sort(byPosition)
  const todo = all.filter(t => !t.done || held.includes(t.id))
  const done = all.filter(t => t.done && !held.includes(t.id))

  async function add() {
    const name = text.trim()
    // Le champ reste actif : on peut noter plusieurs choses à la suite
    input.current?.focus()
    if (!name) return
    setText('')
    const position = all.reduce((m, t) => Math.max(m, t.position), -1) + 1
    const ok = await attempt(() => insertRow('todos', { name, position, budget_id: b.id }))
    if (!ok) setText(now => now || name)
  }

  async function complete(t: Todo, cents: number) {
    // Ça dépasse : le panneau de dépense propose de prendre l'argent ailleurs, puis coche la ligne
    if (cents > Math.max(0, left)) {
      return openSheet({ type: 'expense', preset: { amount: cents, budgetId: b.id, note: t.name, todoId: t.id, over: true } })
    }
    setAsking(null)
    setHeld(h => [...h, t.id])
    await completeTodo(t, cents)
    timers.current.push(window.setTimeout(() => setHeld(h => h.filter(id => id !== t.id)), HOLD_MS))
  }

  if (!all.length && !adding) {
    return locked ? null : (
      <button type="button" className="ghost-btn" onClick={() => setAdding(true)}>
        <Plus size={16} /> Ajouter une liste à faire
      </button>
    )
  }

  const row = (t: Todo) => {
    if (editing === t.id) return <TodoEdit todo={t} onDone={() => setEditing(null)} />
    const expense = t.expense_id ? expenses.find(e => e.id === t.expense_id) : undefined
    return (
      <div className="todo-box">
        <div className={`todo${t.done ? ' is-done' : ''}`}>
          <button
            type="button"
            className={`tick${t.done ? ' on' : ''}${asking === t.id ? ' is-asking' : ''}`}
            role="checkbox"
            aria-checked={t.done}
            aria-label={t.name}
            disabled={locked || held.includes(t.id)}
            onClick={() => (t.done ? void reopenTodo(t) : setAsking(asking === t.id ? null : t.id))}
          >
            <span><Check size={15} strokeWidth={3.2} /></span>
          </button>
          <button type="button" className="todo-text" aria-label={`Modifier ${t.name}`} disabled={locked} onClick={() => setEditing(t.id)}>
            {t.name}
          </button>
          {expense && <span className="todo-amount">{eurosShort(expense.amount)}</span>}
        </div>
        {asking === t.id && !t.done && <AskAmount onValid={cents => void complete(t, cents)} onCancel={() => setAsking(null)} />}
      </div>
    )
  }

  return (
    <section className="todos">
      <div className="block-head">
        <h3 className="sub-title">À faire {todo.length > 0 && <span className="muted">{todo.length}</span>}</h3>
        {!locked && !adding && (
          <button type="button" className="link-btn" aria-label="Ajouter une chose à faire" onClick={() => setAdding(true)}>
            <Plus size={15} /> Ajouter
          </button>
        )}
      </div>

      {todo.length > 0 && (
        <SortableList items={todo} onReorder={ids => void attempt(() => saveOrder('todos', ids))}>
          {row}
        </SortableList>
      )}

      {adding && (
        <form
          className="todo-add"
          onSubmit={e => {
            e.preventDefault()
            void add()
          }}
        >
          <input
            ref={input}
            className="field"
            value={text}
            onChange={e => setText(e.target.value)}
            onBlur={() => { if (!text.trim()) setAdding(false) }}
            placeholder="ex. Cadeau de maman"
            aria-label="Nouvelle chose à faire"
            maxLength={200}
            enterKeyHint="done"
            autoComplete="off"
            autoFocus
          />
          <button type="submit" className="todo-plus" aria-label="Ajouter" disabled={!text.trim()} onMouseDown={e => e.preventDefault()}>
            <Plus size={22} strokeWidth={2.6} />
          </button>
        </form>
      )}

      {done.length > 0 && (
        <>
          <div className="block-head">
            <h3 className="sub-title">Fait <span className="muted">{done.length}</span></h3>
            {!locked && (
              <button type="button" className="link-btn" aria-label="Effacer ce qui est fait" onClick={() => void clearDone(done)}>Effacer</button>
            )}
          </div>
          <div className="list">
            {done.map(t => <div className="list-row" key={t.id}>{row(t)}</div>)}
          </div>
        </>
      )}
    </section>
  )
}

function AskAmount({ onValid, onCancel }: { onValid: (cents: number) => void; onCancel: () => void }) {
  const [amount, setAmount] = useState('')
  const cents = parseEuros(amount) ?? 0
  return (
    // Un appui long ici ne doit pas déplacer la ligne
    <form
      className="todo-ask"
      onPointerDown={e => e.stopPropagation()}
      onSubmit={e => {
        e.preventDefault()
        if (cents) onValid(cents)
      }}
    >
      <p className="label">Combien as-tu dépensé ?</p>
      <div className="inline">
        <MoneyInput value={amount} onChange={setAmount} autoFocus label="Montant dépensé" />
        <button type="submit" className="btn btn-primary btn-sm" disabled={!cents}>Valider</button>
      </div>
      <div className="todo-ask-links">
        <button type="button" className="link-btn" onClick={() => onValid(0)}>Cocher sans dépense</button>
        <button type="button" className="link-btn is-muted" onClick={onCancel}>Annuler</button>
      </div>
    </form>
  )
}

function TodoEdit({ todo: t, onDone }: { todo: Todo; onDone: () => void }) {
  const [name, setName] = useState(t.name)

  function save() {
    onDone()
    const next = name.trim()
    if (next && next !== t.name) void attempt(() => updateNow('todos', t.id, { name: next }))
  }

  return (
    // Un appui long dans le champ sélectionne le texte, il ne déplace pas la ligne
    <div className="todo is-editing" onPointerDown={e => e.stopPropagation()}>
      <input
        className="field"
        value={name}
        onChange={e => setName(e.target.value)}
        onBlur={save}
        onKeyDown={e => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
        aria-label="Modifier"
        maxLength={200}
        enterKeyHint="done"
        autoComplete="off"
        autoFocus
      />
      <button
        type="button"
        className="todo-trash"
        aria-label={`Supprimer ${t.name}`}
        // Garde le champ actif, sinon la ligne se refermerait avant le toucher
        onMouseDown={e => e.preventDefault()}
        onClick={() => {
          onDone()
          void removeTodo(t)
        }}
      >
        <Trash size={18} />
      </button>
    </div>
  )
}
