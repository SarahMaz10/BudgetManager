import { useRef, useState } from 'react'
import { Plus, Trash } from 'lucide-react'
import { Sheet } from '../components/Sheet'
import { SortableList } from '../components/SortableList'
import { clearDone, TickButton, useTodos } from '../components/Todos'
import { RowToggle } from '../components/ui'
import { insertRow, saveOrder, updateNow } from '../lib/store'
import { attempt, closeSheet, showTodosOnHome, useUi } from '../lib/ui'
import { removeTodo } from '../lib/actions'
import type { Todo } from '../lib/types'

/** La liste de choses à faire : on la remplit et on coche quand on veut, sans date ni rappel */
export function TodosSheet({ add }: { add?: boolean }) {
  const { all, todo, done, tick } = useTodos()
  const onHome = useUi(u => u.todosOnHome)
  const [text, setText] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const count = all.filter(t => t.done).length

  async function addTodo() {
    const name = text.trim()
    // Le champ reste actif : on peut noter plusieurs choses à la suite
    input.current?.focus()
    if (!name) return
    setText('')
    const position = all.reduce((m, t) => Math.max(m, t.position), -1) + 1
    const ok = await attempt(() => insertRow('todos', { name, position }))
    if (!ok) setText(now => now || name)
  }

  const row = (t: Todo) =>
    editing === t.id ? (
      <TodoEdit todo={t} onDone={() => setEditing(null)} />
    ) : (
      <div className={`todo${t.done ? ' is-done' : ''}`}>
        <TickButton todo={t} onTick={() => void tick(t)} />
        <button type="button" className="todo-text" aria-label={`Modifier ${t.name}`} onClick={() => setEditing(t.id)}>{t.name}</button>
      </div>
    )

  return (
    <Sheet title="À faire" onClose={closeSheet} tall>
      <form
        className="todo-add"
        onSubmit={e => {
          e.preventDefault()
          void addTodo()
        }}
      >
        <input
          ref={input}
          className="field"
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder="Ajouter une chose à faire…"
          aria-label="Nouvelle chose à faire"
          maxLength={200}
          enterKeyHint="done"
          autoComplete="off"
          autoFocus={add}
        />
        <button type="submit" className="todo-plus" aria-label="Ajouter" disabled={!text.trim()} onMouseDown={e => e.preventDefault()}>
          <Plus size={22} strokeWidth={2.6} />
        </button>
      </form>

      {all.length > 0 ? (
        <div className="todo-progress">
          <span>{count === all.length ? 'Tout est fait 🎉' : `${count} ${count > 1 ? 'faites' : 'faite'} sur ${all.length}`}</span>
          <div className="todo-track"><div style={{ width: `${(count / all.length) * 100}%` }} /></div>
        </div>
      ) : (
        <div className="todo-empty">
          <span aria-hidden="true">📝</span>
          <p>Rien à faire pour l’instant.</p>
          <p className="hint">Note ce que tu veux, coche quand tu en as envie.</p>
        </div>
      )}

      {todo.length > 0 && (
        <SortableList items={todo} onReorder={ids => void attempt(() => saveOrder('todos', ids))}>
          {row}
        </SortableList>
      )}

      {done.length > 0 && (
        <>
          <div className="block-head">
            <h3 className="sub-title">Fait <span className="muted">{done.length}</span></h3>
            <button type="button" className="link-btn" onClick={() => void clearDone(done)}>Effacer</button>
          </div>
          <div className="list">
            {done.map(t => <div className="list-row" key={t.id}>{row(t)}</div>)}
          </div>
        </>
      )}

      {all.length > 0 && <p className="hint">Touche un texte pour le modifier ou le supprimer.</p>}
      <RowToggle label="Afficher à l’accueil" hint="Sinon, la liste reste dans l’onglet Plus." checked={onHome} onChange={showTodosOnHome} />
    </Sheet>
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
