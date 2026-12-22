import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowLeftRight, ArrowUp, ChevronLeft, ChevronRight, Funnel, Plus, Search, X } from 'lucide-react'
import { Donut } from '../components/Donut'
import { ExpenseRow } from '../components/ExpenseRow'
import { GoalMoveRow, IncomeRow, TransferRow } from '../components/HistoryRows'
import { WeekStrip } from '../components/WeekStrip'
import { Amount, MethodIcon } from '../components/ui'
import { useData } from '../lib/store'
import { openSheet, useUi } from '../lib/ui'
import { byStartDesc, COLORS, currentPeriod, net, summary } from '../lib/selectors'
import { dayTitle, eurosShort, toInput, toISO, todayISO, weekStart } from '../lib/format'
import { PAYMENT_METHODS } from '../lib/defaults'
import type { Budget, Expense, GoalMove, Income, Period, Transfer } from '../lib/types'

type Kind = 'expense' | 'income' | 'move'

const KINDS: { id: Kind; label: string }[] = [
  { id: 'expense', label: 'Dépenses' },
  { id: 'income', label: 'Revenus' },
  { id: 'move', label: 'Virements' },
]

type Item = {
  key: string
  kind: Kind
  date: string
  at: string
  /** Effet sur le total du jour : + pour un revenu, − pour une dépense, 0 pour un déplacement */
  cents: number
  text: string
} & (
  | { type: 'expense'; e: Expense; cat: string }
  | { type: 'income'; i: Income }
  | { type: 'transfer'; t: Transfer }
  | { type: 'goal'; m: GoalMove }
)

const DAYS_PER_PAGE = 30

/** Minuscules et sans accents, pour que "epargne" trouve "Épargne" */
const fold = (s: string) => s.toLocaleLowerCase('fr').normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Même catégorie d'un mois à l'autre ; une catégorie ponctuelle se reconnaît à son nom */
const catKey = (b: Budget | undefined) => b?.category_id ?? `nom:${fold(b?.name ?? '')}`

export function Expenses() {
  const s = useData()
  const periods = [...s.periods].sort(byStartDesc)
  const current = currentPeriod(s.periods)

  const [week, setWeek] = useState(() => weekStart(todayISO()))
  const [day, setDay] = useState<string | null>(null)
  const [kind, setKind] = useState<Kind | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [cat, setCat] = useState<string | null>(null)
  const [method, setMethod] = useState<string | null>(null)
  const [limit, setLimit] = useState(DAYS_PER_PAGE)

  const { expenses, incomes, transfers, goal_moves, budgets, goals } = s
  const items = useMemo(() => {
    const budgetById = new Map(budgets.map(b => [b.id, b]))
    const goalById = new Map(goals.map(g => [g.id, g]))
    const list: Item[] = []
    for (const e of expenses) {
      const b = budgetById.get(e.budget_id)
      list.push({
        type: 'expense', kind: 'expense', key: e.id, date: e.spent_on, at: e.created_at, e, cat: catKey(b),
        cents: -net(e), text: [e.note, b?.name, e.payment_method, toInput(e.amount)].join(' '),
      })
    }
    for (const i of incomes) {
      list.push({
        type: 'income', kind: 'income', key: i.id, date: i.received_on, at: i.created_at, i,
        cents: i.amount, text: [i.label, toInput(i.amount)].join(' '),
      })
    }
    for (const t of transfers) {
      list.push({
        type: 'transfer', kind: 'move', key: t.id, date: toISO(new Date(t.created_at)), at: t.created_at, t,
        cents: 0, text: [budgetById.get(t.from_budget)?.name, budgetById.get(t.to_budget)?.name, toInput(t.amount)].join(' '),
      })
    }
    for (const m of goal_moves) {
      list.push({
        type: 'goal', kind: 'move', key: m.id, date: m.moved_on, at: m.created_at, m,
        cents: 0, text: [goalById.get(m.goal_id)?.name, m.note, 'epargne', toInput(Math.abs(m.amount))].join(' '),
      })
    }
    return list.sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at))
  }, [expenses, incomes, transfers, goal_moves, budgets, goals])

  // Catégories et moyens de paiement qu'on retrouve dans les dépenses, pour le filtre
  const { cats, methods } = useMemo(() => {
    const used = new Set(expenses.map(e => e.budget_id))
    const byKey = new Map<string, Budget>()
    for (const b of [...budgets].sort((x, y) => x.created_at.localeCompare(y.created_at))) {
      if (used.has(b.id)) byKey.set(catKey(b), b)
    }
    const usedMethods = new Set(expenses.map(e => e.payment_method).filter((m): m is string => Boolean(m)))
    return {
      cats: [...byKey].map(([key, b]) => ({ key, label: `${b.emoji} ${b.name}` })).sort((x, y) => x.label.localeCompare(y.label, 'fr')),
      methods: [...PAYMENT_METHODS.filter(m => usedMethods.has(m)), ...[...usedMethods].filter(m => !PAYMENT_METHODS.includes(m))],
    }
  }, [expenses, budgets])

  if (!periods.length && !items.length) {
    return (
      <>
        <Head />
        <p className="empty-note">Ton historique apparaîtra ici dès que tu auras commencé ton premier mois.</p>
      </>
    )
  }

  const q = fold(query.trim())
  const filtered = items.filter(
    it =>
      (!kind || it.kind === kind) &&
      (!q || fold(it.text).includes(q)) &&
      (!cat || (it.type === 'expense' && it.cat === cat)) &&
      (!method || (it.type === 'expense' && it.e.payment_method === method)),
  )
  const marked = new Set(filtered.map(it => it.date))
  const shown = day ? filtered.filter(it => it.date === day) : filtered

  const groups: { date: string; items: Item[]; total: number }[] = []
  for (const it of shown) {
    const last = groups[groups.length - 1]
    if (last?.date === it.date) {
      last.items.push(it)
      last.total += it.cents
    } else groups.push({ date: it.date, items: [it], total: it.cents })
  }

  const narrowed = Boolean(kind || q || cat || method)
  const spent = shown.reduce((a, it) => (it.type === 'expense' ? a - it.cents : a), 0)
  const received = shown.reduce((a, it) => (it.type === 'income' ? a + it.cents : a), 0)
  const canAddOnDay = Boolean(day && current && day >= current.start_date)

  const pickWeek = (start: string) => {
    setWeek(start)
    setDay(null)
  }

  return (
    <>
      <Head />

      {periods.length > 0 && <Breakdown periods={periods} />}

      <WeekStrip start={week} onWeek={pickWeek} selected={day} onSelect={setDay} marked={marked} />

      <div className="filters">
        <button
          type="button"
          className={`round-btn${searchOpen ? ' on' : ''}`}
          aria-label="Chercher"
          aria-expanded={searchOpen}
          onClick={() => {
            if (searchOpen) setQuery('')
            setSearchOpen(!searchOpen)
          }}
        >
          <Search size={18} />
        </button>
        <div className="filters-chips" role="group" aria-label="Type de mouvement">
          {KINDS.map(k => (
            <button
              type="button"
              key={k.id}
              className={`chip${kind === k.id ? ' on' : ''}`}
              aria-pressed={kind === k.id}
              onClick={() => setKind(kind === k.id ? null : k.id)}
            >
              {k.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={`round-btn${filtersOpen ? ' on' : ''}`}
          aria-label="Filtrer par catégorie ou paiement"
          aria-expanded={filtersOpen}
          onClick={() => setFiltersOpen(!filtersOpen)}
        >
          <Funnel size={17} />
          {(cat || method) && !filtersOpen && <span className="round-dot" />}
        </button>
      </div>

      {searchOpen && (
        <label className="search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            placeholder="Note, catégorie, montant…"
            value={query}
            onChange={e => setQuery(e.target.value)}
            aria-label="Chercher dans l’historique"
            autoFocus
          />
          {query && (
            <button type="button" className="search-clear" aria-label="Effacer" onClick={() => setQuery('')}>
              <X size={16} />
            </button>
          )}
        </label>
      )}

      {filtersOpen && (
        <div className="card filter-panel">
          <p className="label">Catégorie</p>
          {cats.length ? (
            <div className="chips">
              {cats.map(c => (
                <button
                  type="button"
                  key={c.key}
                  className={`chip${cat === c.key ? ' on' : ''}`}
                  aria-pressed={cat === c.key}
                  onClick={() => setCat(cat === c.key ? null : c.key)}
                >
                  {c.label}
                </button>
              ))}
            </div>
          ) : (
            <p className="hint">Aucune dépense pour l’instant.</p>
          )}
          {methods.length > 1 && (
            <>
              <p className="label">Paiement</p>
              <div className="chips">
                {methods.map(m => (
                  <button
                    type="button"
                    key={m}
                    className={`chip chip-icon${method === m ? ' on' : ''}`}
                    aria-pressed={method === m}
                    onClick={() => setMethod(method === m ? null : m)}
                  >
                    <MethodIcon method={m} /> {m}
                  </button>
                ))}
              </div>
            </>
          )}
          {(cat || method) && (
            <button type="button" className="link-btn" onClick={() => { setCat(null); setMethod(null) }}>
              <X size={14} /> Effacer les filtres
            </button>
          )}
        </div>
      )}

      {narrowed && shown.length > 0 && (
        <p className="filter-sum">
          <span>
            {shown.length} {shown.length > 1 ? 'mouvements' : 'mouvement'}
          </span>
          {spent > 0 && <Amount cents={spent} sign="−" tone="out" />}
          {received > 0 && <Amount cents={received} sign="+" tone="in" />}
        </p>
      )}

      {groups.length ? (
        groups.slice(0, limit).map(g => (
          <section key={g.date} className="feed-day">
            <h3 className="feed-head">
              <span>{dayTitle(g.date)}</span>
              {g.total !== 0 && (
                <span className={`pill ${g.total > 0 ? 'pill-in' : 'pill-out'}`}>
                  {g.total > 0 ? <ArrowUp size={13} strokeWidth={2.6} /> : <ArrowDown size={13} strokeWidth={2.6} />}
                  <Amount cents={g.total} />
                </span>
              )}
            </h3>
            <div className="feed">
              {g.items.map(it => {
                switch (it.type) {
                  case 'expense': return <ExpenseRow key={it.key} expense={it.e} showCategory />
                  case 'income': return <IncomeRow key={it.key} income={it.i} />
                  case 'transfer': return <TransferRow key={it.key} transfer={it.t} />
                  case 'goal': return <GoalMoveRow key={it.key} move={it.m} />
                }
              })}
            </div>
          </section>
        ))
      ) : (
        <p className="empty-note">
          {day ? 'Rien ce jour-là.' : narrowed ? 'Rien ne correspond.' : 'Rien pour l’instant.'}
        </p>
      )}

      {canAddOnDay && day && (
        <button type="button" className="link-btn" onClick={() => openSheet({ type: 'expense', preset: { date: day } })}>
          <Plus size={16} /> Ajouter une dépense ce jour-là
        </button>
      )}

      {groups.length > limit && (
        <button type="button" className="btn btn-secondary" onClick={() => setLimit(limit + DAYS_PER_PAGE)}>
          Afficher plus ancien
        </button>
      )}

      {current && (
        <>
          <div className="quick-space" aria-hidden="true" />
          <QuickActions hidden={searchOpen || filtersOpen} />
        </>
      )}
    </>
  )
}

function Head() {
  return (
    <header className="page-head">
      <div>
        <p className="eyebrow">Mon argent</p>
        <h1 className="page-title">Historique</h1>
      </div>
    </header>
  )
}

/** Le graphique de répartition d'un mois, avec des flèches pour passer d'un mois à l'autre */
function Breakdown({ periods }: { periods: Period[] }) {
  const s = useData()
  const [index, setIndex] = useState(0)
  const at = Math.min(index, periods.length - 1)
  const period = periods[at]

  const sum = summary(s, period)
  const parts = sum.budgets
    .map((b, i) => ({ key: b.id, value: Math.max(0, sum.spentMap.get(b.id) ?? 0), color: COLORS[i % COLORS.length], budget: b }))
    .filter(p => p.value > 0)
    .sort((a, b) => b.value - a.value)
  const total = parts.reduce((a, p) => a + p.value, 0)

  return (
    <section className="card">
      <div className="card-top">
        <h2 className="block-title">Répartition</h2>
        <div className="pager">
          {periods.length > 1 && (
            <button type="button" className="icon-btn" aria-label="Mois précédent" disabled={at >= periods.length - 1} onClick={() => setIndex(at + 1)}>
              <ChevronLeft size={16} />
            </button>
          )}
          <span className="pager-label">{period.label}</span>
          {periods.length > 1 && (
            <button type="button" className="icon-btn" aria-label="Mois suivant" disabled={at === 0} onClick={() => setIndex(at - 1)}>
              <ChevronRight size={16} />
            </button>
          )}
        </div>
      </div>
      {parts.length ? (
        <div className="donut-wrap">
          <Donut parts={parts}>
            <span className="donut-k">Dépensé</span>
            <span className="donut-v">{eurosShort(total)}</span>
          </Donut>
          <ul className="legend">
            {parts.map(p => (
              <li key={p.key}>
                <span className="legend-dot" style={{ background: p.color }} />
                <span className="legend-name">
                  {p.budget.emoji} {p.budget.name}
                </span>
                <span className="legend-v">{eurosShort(p.value)}</span>
                <span className="legend-pct">{Math.round((p.value / total) * 100)} %</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="hint">Pas encore de dépense ce mois-là.</p>
      )}
    </section>
  )
}

/** Boutons flottants : déplacer de l'argent, ajouter un revenu. Ils s'effacent quand on descend dans la liste. */
function QuickActions({ hidden: forced }: { hidden: boolean }) {
  const toastOn = useUi(u => u.toast !== null)
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    let last = window.scrollY
    const onScroll = () => {
      const y = window.scrollY
      if (Math.abs(y - last) < 8) return
      setHidden(y > last && y > 120)
      last = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <div className={`quick${hidden || forced || toastOn ? ' is-hidden' : ''}`}>
      <button type="button" aria-label="Déplacer de l’argent entre catégories" onClick={() => openSheet({ type: 'move' })}>
        <ArrowLeftRight size={22} strokeWidth={2.4} />
      </button>
      <button type="button" aria-label="Ajouter un revenu" onClick={() => openSheet({ type: 'incomes' })}>
        +€
      </button>
    </div>
  )
}
