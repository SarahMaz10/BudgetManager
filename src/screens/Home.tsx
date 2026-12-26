import { ArrowLeftRight, ArrowUpDown, CalendarPlus, ChevronRight, HandCoins, ListChecks, Plus, TriangleExclamationPoint, Wallet } from 'lucide-react'
import { Bar } from '../components/Bar'
import { Logo } from '../components/Logo'
import { insertRow, deleteRow, useData } from '../lib/store'
import { useSession } from '../lib/session'
import { attempt, openSheet, toast } from '../lib/ui'
import { byPosition, currentPeriod, leftOf, pendingRefunds, summary, UNALLOCATED } from '../lib/selectors'
import { dayLong, euros, eurosShort, todayISO } from '../lib/format'
import type { Budget, Shortcut } from '../lib/types'

export function Home() {
  const s = useData()
  const period = currentPeriod(s.periods)
  const name = useSession(st => st.account?.name)

  if (!period) {
    return (
      <div className="empty-month">
        <Logo size={88} />
        <p className="eyebrow">{name ? `Bonjour ${name}` : 'Bonjour'}</p>
        <h1 className="page-title">Ta paie est arrivée ?</h1>
        <p className="muted">Indique combien tu as reçu et répartis-le dans tes catégories.</p>
        <button type="button" className="btn btn-primary" onClick={() => openSheet({ type: 'newMonth' })}>
          <CalendarPlus size={18} /> Commencer mon mois
        </button>
      </div>
    )
  }

  const sum = summary(s, period)
  const threshold = s.settings?.low_threshold ?? 0
  const overs = sum.budgets.filter(b => leftOf(sum, b) < 0)
  const refunds = pendingRefunds(s)
  const owed = refunds.reduce((a, e) => a + (e.refund_amount ?? 0), 0)
  const shortcuts = [...s.shortcuts].sort(byPosition)

  async function addFromShortcut(sc: Shortcut) {
    const b = sum.budgets.find(x => x.category_id === sc.category_id)
    const preset = { amount: sc.amount, budgetId: b?.id, note: sc.label, method: sc.payment_method }
    // Si la catégorie manque ou que ça dépasse, on passe par le formulaire pour décider
    if (!b || sc.amount > leftOf(sum, b)) {
      openSheet({ type: 'expense', preset })
      return
    }
    await attempt(async () => {
      const created = await insertRow('expenses', {
        period_id: period.id,
        budget_id: b.id,
        amount: sc.amount,
        spent_on: todayISO(),
        note: sc.label,
        payment_method: sc.payment_method,
      })
      toast(`${sc.emoji} ${sc.label} · ${euros(sc.amount)}`, { undo: () => void attempt(() => deleteRow('expenses', created.id)) })
    })
  }

  return (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">{name ? `Bonjour ${name}` : 'Bonjour'}</p>
          <h1 className="page-title">{period.label}</h1>
          <p className="muted small">Depuis le {dayLong(period.start_date).toLowerCase()}</p>
        </div>
        <button type="button" className="pill-btn" onClick={() => openSheet({ type: 'newMonth' })}>
          <CalendarPlus size={16} /> Nouveau mois
        </button>
      </header>

      <section className="hero">
        <div className="hero-top">
          <p className="hero-k">Reste ce mois-ci</p>
          <button type="button" className="hero-chip" onClick={() => openSheet({ type: 'incomes' })}>
            <Wallet size={14} /> Revenus
          </button>
        </div>
        <p className={`hero-amount${sum.remaining < 0 ? ' text-over' : ''}`}>{euros(sum.remaining)}</p>
        <p className="hero-sub">
          sur {euros(sum.income)} de revenus · {euros(sum.spent)} dépensés
        </p>
        <Bar spent={sum.spent} total={sum.income} />
        {sum.unallocated > 0 && (
          <button type="button" className="hero-note" onClick={() => openSheet({ type: 'move', fromId: UNALLOCATED })}>
            <span>{euros(sum.unallocated)} pas encore répartis</span>
            <span className="hero-note-cta">Répartir <ChevronRight size={14} /></span>
          </button>
        )}
        {sum.unallocated < 0 && (
          <button type="button" className="hero-note is-warn" onClick={() => openSheet({ type: 'move', toId: UNALLOCATED })}>
            <span>Tes catégories dépassent tes revenus de {euros(-sum.unallocated)}</span>
            <span className="hero-note-cta">Ajuster <ChevronRight size={14} /></span>
          </button>
        )}
      </section>

      {(sum.remaining < threshold || overs.length > 0) && (
        <section className="alerts" aria-label="Alertes">
          {sum.remaining < 0 ? (
            <div className="alert is-over">
              <TriangleExclamationPoint size={18} />
              <span>Tu as dépensé {euros(-sum.remaining)} de plus que tes revenus.</span>
            </div>
          ) : sum.remaining < threshold ? (
            <div className="alert is-warn">
              <TriangleExclamationPoint size={18} />
              <span>Il te reste moins de {eurosShort(threshold)} pour finir le mois.</span>
            </div>
          ) : null}
          {overs.map(b => (
            <button type="button" key={b.id} className="alert is-over" onClick={() => openSheet({ type: 'budget', budgetId: b.id })}>
              <span className="alert-emoji">{b.emoji}</span>
              <span>
                {b.name} est dépassée de {euros(-leftOf(sum, b))}
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
        </section>
      )}

      <section className="block">
        <div className="shortcuts" role="list">
          {shortcuts.map(sc => (
            <button type="button" role="listitem" key={sc.id} className="shortcut" onClick={() => void addFromShortcut(sc)}>
              <span className="shortcut-emoji">{sc.emoji}</span>
              <span className="shortcut-label">{sc.label}</span>
              <span className="shortcut-amount">{eurosShort(sc.amount)}</span>
            </button>
          ))}
          <button type="button" className="shortcut shortcut-add" onClick={() => openSheet({ type: shortcuts.length ? 'shortcutList' : 'shortcut' })}>
            <span className="shortcut-emoji"><Plus size={18} /></span>
            <span className="shortcut-label">{shortcuts.length ? 'Gérer' : 'Raccourci'}</span>
          </button>
        </div>
      </section>

      {owed > 0 && (
        <button type="button" className="card-row" onClick={() => openSheet({ type: 'refunds' })}>
          <span className="card-row-icon"><HandCoins size={20} /></span>
          <span className="row-main">
            <span className="row-title">On te doit {euros(owed)}</span>
            <span className="row-sub">{refunds.length} remboursement{refunds.length > 1 ? 's' : ''} en attente</span>
          </span>
          <ChevronRight size={18} className="muted" />
        </button>
      )}

      <section className="block">
        <div className="block-head">
          <h2 className="block-title">Catégories</h2>
          <div className="block-links">
            {sum.budgets.length > 1 && (
              <button type="button" className="link-btn" aria-label="Changer l’ordre des catégories de ce mois" onClick={() => openSheet({ type: 'monthOrder' })}>
                <ArrowUpDown size={15} /> Ordre
              </button>
            )}
            <button type="button" className="link-btn" aria-label="Déplacer de l’argent entre catégories" onClick={() => openSheet({ type: 'move' })}>
              <ArrowLeftRight size={15} /> Déplacer
            </button>
          </div>
        </div>
        <div className="cats">
          {sum.budgets.map(b => (
            <CategoryRow key={b.id} budget={b} spent={sum.spentMap.get(b.id) ?? 0} />
          ))}
        </div>
        <button type="button" className="ghost-btn" onClick={() => openSheet({ type: 'addBudget' })}>
          <Plus size={16} /> Ajouter une catégorie à ce mois
        </button>
      </section>
    </>
  )
}

function CategoryRow({ budget: b, spent }: { budget: Budget; spent: number }) {
  const left = b.amount - spent
  const todo = useData(s => s.todos.filter(t => t.budget_id === b.id && !t.done).length)
  const state = left < 0 ? 'over' : b.amount > 0 && spent / b.amount >= 0.85 ? 'warn' : 'ok'
  return (
    <button type="button" className="cat" onClick={() => openSheet({ type: 'budget', budgetId: b.id })}>
      <span className="cat-top">
        <span className="cat-emoji">{b.emoji}</span>
        <span className="cat-name">{b.name}</span>
        <span className={`cat-left is-${state}`}>
          {left >= 0 ? `reste ${euros(left)}` : `${euros(-left)} de trop`}
        </span>
      </span>
      {b.note && <span className="cat-note">{b.note}</span>}
      {todo > 0 && <span className="cat-todo"><ListChecks size={15} /> {todo} à faire</span>}
      <Bar spent={spent} total={b.amount} />
    </button>
  )
}
