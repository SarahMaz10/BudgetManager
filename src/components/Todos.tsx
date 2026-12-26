import { useEffect, useRef, useState } from 'react'
import { Check, ChevronRight, Plus } from 'lucide-react'
import { deleteRow, insertRows, updateNow, useData } from '../lib/store'
import { attempt, openSheet, toast } from '../lib/ui'
import { byPosition } from '../lib/selectors'
import type { Todo } from '../lib/types'

/** Le temps de voir la coche avant que la ligne change de place */
const HOLD_MS = 500
const SHOWN = 3

export const setDone = (t: Todo, done: boolean) => attempt(() => updateNow('todos', t.id, { done }))

export async function clearDone(done: Todo[]) {
  const ok = await attempt(async () => { await Promise.all(done.map(t => deleteRow('todos', t.id))) })
  if (!ok) return
  const copies = done.map(({ name, done: d, position }) => ({ name, done: d, position }))
  toast(done.length > 1 ? `${done.length} choses effacées` : `« ${done[0].name} » effacée`, {
    undo: () => void attempt(() => insertRows('todos', copies)),
  })
}

/** Ce qui reste à faire et ce qui est fait ; une ligne qu'on vient de cocher garde sa place un instant */
export function useTodos() {
  const todos = useData(s => s.todos)
  const [held, setHeld] = useState<Record<string, boolean>>({})
  const timers = useRef(new Map<string, number>())
  useEffect(() => () => timers.current.forEach(t => clearTimeout(t)), [])

  function tick(t: Todo) {
    clearTimeout(timers.current.get(t.id))
    setHeld(h => ({ ...h, [t.id]: h[t.id] ?? t.done }))
    timers.current.set(t.id, window.setTimeout(() => {
      timers.current.delete(t.id)
      setHeld(({ [t.id]: _, ...rest }) => rest)
    }, HOLD_MS))
    return setDone(t, !t.done)
  }

  const sorted = [...todos].sort(byPosition)
  const isDone = (t: Todo) => held[t.id] ?? t.done
  return { all: sorted, todo: sorted.filter(t => !isDone(t)), done: sorted.filter(isDone), tick }
}

export function TickButton({ todo: t, onTick }: { todo: Todo; onTick: () => void }) {
  return (
    <button type="button" className={`tick${t.done ? ' on' : ''}`} role="checkbox" aria-checked={t.done} aria-label={t.name} onClick={onTick}>
      <span><Check size={15} strokeWidth={3.2} /></span>
    </button>
  )
}

/** À l'accueil : les prochaines choses à faire, à cocher sans ouvrir la liste */
export function HomeTodos() {
  const { all, todo, tick } = useTodos()

  if (!all.length) {
    return (
      <button type="button" className="ghost-btn" onClick={() => openSheet({ type: 'todos', add: true })}>
        <Plus size={16} /> Noter une chose à faire
      </button>
    )
  }

  const more = todo.length - SHOWN
  return (
    <section className="block">
      <div className="block-head">
        <h2 className="block-title">À faire</h2>
        <button type="button" className="link-btn" aria-label="Ajouter une chose à faire" onClick={() => openSheet({ type: 'todos', add: true })}>
          <Plus size={15} /> Ajouter
        </button>
      </div>
      <div className="list todos">
        {todo.slice(0, SHOWN).map(t => (
          <div className={`todo${t.done ? ' is-done' : ''}`} key={t.id}>
            <TickButton
              todo={t}
              onTick={() => {
                const done = !t.done
                void tick(t).then(ok => {
                  if (ok && done) toast(`Fait : ${t.name}`, { undo: () => void setDone(t, false) })
                })
              }}
            />
            <button type="button" className="todo-text" onClick={() => openSheet({ type: 'todos' })}>{t.name}</button>
          </div>
        ))}
        <button type="button" className="todo-more" onClick={() => openSheet({ type: 'todos' })}>
          <span>{more > 0 ? `Encore ${more} de plus` : todo.length ? 'Voir toute la liste' : 'Tout est fait 🎉'}</span>
          <ChevronRight size={16} />
        </button>
      </div>
    </section>
  )
}
