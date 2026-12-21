import { useState } from 'react'
import { Check, Plus, X } from 'lucide-react'
import { Sheet } from '../components/Sheet'
import { Bar } from '../components/Bar'
import { Chips, MoneyInput, NameWithEmoji, RowToggle } from '../components/ui'
import { insertRow, insertRows, updateRow, useData } from '../lib/store'
import { attempt, closeAllSheets, closeSheet, toast } from '../lib/ui'
import { activeCategories, byPosition, byStartDesc, currentPeriod, incomesOf, summary } from '../lib/selectors'
import { defaultLabel, euros, eurosShort, parseEuros, toInput, todayISO } from '../lib/format'
import { IncomeSourceChips } from './IncomesSheet'

interface Draft {
  key: string
  categoryId: string | null
  name: string
  emoji: string
  on: boolean
  amount: string
  keep: boolean
  last?: number
}

interface IncomeDraft {
  key: string
  label: string
  amount: string
  last?: number
}

const STEPS = ['Fin du mois', 'Revenus', 'Catégories', 'Récurrentes']

export function NewMonthSheet() {
  const s = useData()
  const current = currentPeriod(s.periods)
  const closing = current ? summary(s, current) : null
  const goals = s.goals.filter(g => !g.archived).sort(byPosition)
  const base = activeCategories(s)

  // Le dernier mois sert de rappel : ses montants et ses sources de revenu
  const previous = current ?? [...s.periods].sort(byStartDesc)[0]
  const lastBudgets = previous ? s.budgets.filter(b => b.period_id === previous.id) : []
  const lastAmount = (categoryId: string) => lastBudgets.find(b => b.category_id === categoryId)?.amount
  const lastIncomes = previous ? incomesOf(s, previous.id) : []

  const [step, setStep] = useState(current ? 0 : 1)
  const [goalId, setGoalId] = useState<string>(goals[0]?.id ?? '')
  const [incomes, setIncomes] = useState<IncomeDraft[]>(() => {
    const labels = [...new Set(lastIncomes.map(i => i.label))]
    return (labels.length ? labels : ['Salaire']).map(label => ({
      key: label,
      label,
      amount: '',
      last: lastIncomes.filter(i => i.label === label).reduce((a, i) => a + i.amount, 0) || undefined,
    }))
  })
  const [focusKey, setFocusKey] = useState<string | null>(null)
  const [start, setStart] = useState(todayISO())
  const [label, setLabel] = useState(defaultLabel(todayISO()))
  const [labelTouched, setLabelTouched] = useState(false)
  const [drafts, setDrafts] = useState<Draft[]>(() =>
    base.map(c => ({ key: c.id, categoryId: c.id, name: c.name, emoji: c.emoji, on: true, amount: '', keep: true, last: lastAmount(c.id) })),
  )
  const [adding, setAdding] = useState(false)
  const [newEmoji, setNewEmoji] = useState('🎂')
  const [newName, setNewName] = useState('')
  const [newAmount, setNewAmount] = useState('')
  const [newKeep, setNewKeep] = useState(false)
  const activeRecurring = s.recurring.filter(r => r.active)
  const [recurringOn, setRecurringOn] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(activeRecurring.map(r => [r.id, true])),
  )
  const [busy, setBusy] = useState(false)

  const incomeCents = incomes.reduce((a, d) => a + (parseEuros(d.amount) ?? 0), 0)
  const unnamedIncome = incomes.some(d => parseEuros(d.amount) && !d.label.trim())
  const allocated = drafts.filter(d => d.on).reduce((a, d) => a + (parseEuros(d.amount) ?? 0), 0)
  const toAllocate = incomeCents - allocated
  const includedCategories = new Set(drafts.filter(d => d.on && d.categoryId).map(d => d.categoryId))
  const hasLast = drafts.some(d => d.last)

  const patch = (key: string, p: Partial<Draft>) => setDrafts(ds => ds.map(d => (d.key === key ? { ...d, ...p } : d)))
  const patchIncome = (key: string, p: Partial<IncomeDraft>) => setIncomes(xs => xs.map(x => (x.key === key ? { ...x, ...p } : x)))

  function addIncome(source: string) {
    const key = `source-${Date.now()}`
    setIncomes(xs => [...xs, { key, label: source, amount: '' }])
    setFocusKey(key)
  }

  function onStart(v: string) {
    setStart(v)
    if (!labelTouched) setLabel(defaultLabel(v || todayISO()))
  }

  function addDraft() {
    if (!newName.trim()) return
    setDrafts(ds => [
      ...ds,
      { key: `nouvelle-${Date.now()}`, categoryId: null, name: newName.trim(), emoji: newEmoji, on: true, amount: newAmount, keep: newKeep },
    ])
    setAdding(false)
    setNewName('')
    setNewAmount('')
    setNewKeep(false)
  }

  async function finish() {
    if (!incomeCents || unnamedIncome) return setStep(1)
    setBusy(true)
    const finalLabel = label.trim() || defaultLabel(start)
    const ok = await attempt(async () => {
      // 1. Clôture du mois en cours : le reste part dans l'objectif choisi
      if (current && closing) {
        if (closing.remaining > 0 && goalId) {
          await insertRow('goal_moves', {
            goal_id: goalId,
            period_id: current.id,
            amount: closing.remaining,
            moved_on: todayISO(),
            note: `Reste de ${current.label}`,
          })
        }
        await updateRow('periods', current.id, { closed_at: new Date().toISOString() })
      }

      // 2. Les nouvelles catégories à garder deviennent des catégories de base
      const active = drafts.filter(d => d.on)
      const toCreate = active.filter(d => !d.categoryId && d.keep)
      const created = await insertRows(
        'categories',
        toCreate.map((d, i) => ({ name: d.name, emoji: d.emoji, position: s.categories.length + i })),
      )
      const categoryIdOf = (d: Draft) =>
        d.categoryId ?? (d.keep ? (created.find(c => c.name === d.name && c.emoji === d.emoji)?.id ?? null) : null)

      // 3. Le mois, ses revenus et ses enveloppes
      const period = await insertRow('periods', { label: finalLabel, start_date: start })
      await insertRows(
        'incomes',
        incomes
          .filter(d => (parseEuros(d.amount) ?? 0) > 0)
          .map(d => ({ period_id: period.id, label: d.label.trim(), amount: parseEuros(d.amount) ?? 0, received_on: start })),
      )
      const budgets = await insertRows(
        'budgets',
        active.map((d, i) => ({
          period_id: period.id,
          category_id: categoryIdOf(d),
          name: d.name,
          emoji: d.emoji,
          amount: parseEuros(d.amount) ?? 0,
          position: i,
        })),
      )

      // 4. Les dépenses récurrentes
      await insertRows(
        'expenses',
        activeRecurring
          .filter(r => recurringOn[r.id])
          .flatMap(r => {
            const b = budgets.find(x => x.category_id === r.category_id)
            return b
              ? [{ period_id: period.id, budget_id: b.id, amount: r.amount, spent_on: start, note: r.name, payment_method: r.payment_method, recurring_id: r.id }]
              : []
          }),
      )
    })
    setBusy(false)
    if (ok) {
      closeAllSheets()
      toast(`C’est parti pour ${finalLabel} !`)
    }
  }

  const canNext = step !== 1 || (incomeCents > 0 && !unnamedIncome)
  const isLast = step === STEPS.length - 1
  const firstStep = current ? 0 : 1

  const footer = (
    <div className="grid-2">
      <button type="button" className="btn btn-ghost" onClick={() => (step > firstStep ? setStep(step - 1) : closeSheet())}>
        {step > firstStep ? 'Retour' : 'Annuler'}
      </button>
      {isLast ? (
        <button type="button" className="btn btn-primary" disabled={busy || !incomeCents} onClick={() => void finish()}>
          Commencer
        </button>
      ) : (
        <button type="button" className="btn btn-primary" disabled={!canNext} onClick={() => setStep(step + 1)}>
          Suivant
        </button>
      )}
    </div>
  )

  return (
    <Sheet title="Nouveau mois" onClose={closeSheet} footer={footer} tall>
      <ol className="steps" aria-label="Étapes">
        {STEPS.map((name, i) =>
          i < firstStep ? null : (
            <li key={name} className={i === step ? 'on' : i < step ? 'done' : ''}>
              <span className="step-dot">{i < step ? <Check size={12} strokeWidth={3} /> : i - firstStep + 1}</span>
              <span className="step-name">{name}</span>
            </li>
          ),
        )}
      </ol>

      {step === 0 && current && closing && (
        <div className="stack">
          <p className="lead">On termine {current.label}.</p>
          <div className="recap">
            <div><span>Revenus</span><strong>{euros(closing.income)}</strong></div>
            <div><span>Dépensé</span><strong>{euros(closing.spent)}</strong></div>
            <div className="recap-total">
              <span>{closing.remaining >= 0 ? 'Il te reste' : 'Dépassé de'}</span>
              <strong className={closing.remaining >= 0 ? 'text-ok' : 'text-over'}>{euros(Math.abs(closing.remaining))}</strong>
            </div>
          </div>
          {closing.remaining > 0 ? (
            goals.length ? (
              <>
                <p className="label">Mettre {euros(closing.remaining)} de côté dans</p>
                <Chips
                  options={[...goals.map(g => ({ value: g.id, label: `${g.emoji} ${g.name}` })), { value: '', label: 'Ne rien mettre de côté' }]}
                  value={goalId}
                  onChange={setGoalId}
                />
              </>
            ) : (
              <p className="hint">Crée un objectif dans l’onglet Épargne pour y mettre ton reste de fin de mois.</p>
            )
          ) : (
            <p className="hint">Pas de reste à mettre de côté ce mois-ci.</p>
          )}
        </div>
      )}

      {step === 1 && (
        <div className="stack">
          <p className="lead">Qu’as-tu reçu ce mois-ci ?</p>
          <div className="income-list">
            {incomes.map(d => (
              <div key={d.key} className="income-row">
                <input
                  className="income-label"
                  value={d.label}
                  onChange={e => patchIncome(d.key, { label: e.target.value })}
                  placeholder="Nom du revenu"
                  aria-label="Nom du revenu"
                  autoFocus={d.key === focusKey && !d.label}
                />
                <MoneyInput
                  value={d.amount}
                  onChange={v => patchIncome(d.key, { amount: v })}
                  label={`Montant ${d.label || 'du revenu'}`}
                  autoFocus={d.key === focusKey && Boolean(d.label)}
                />
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Retirer ${d.label || 'ce revenu'}`}
                  onClick={() => setIncomes(xs => xs.filter(x => x.key !== d.key))}
                >
                  <X size={16} />
                </button>
                {d.last ? <span className="draft-last income-last">le mois dernier : {eurosShort(d.last)}</span> : null}
              </div>
            ))}
          </div>
          <IncomeSourceChips present={incomes.map(d => d.label)} onAdd={addIncome} />
          <div className="total-row">
            <span>Total</span>
            <span>{euros(incomeCents)}</span>
          </div>
          {unnamedIncome && <p className="hint text-warn">Donne un nom à chaque revenu.</p>}
          <div className="grid-2">
            <label className="field-label">
              Début du mois
              <input className="field" type="date" value={start} onChange={e => onStart(e.target.value)} />
            </label>
            <label className="field-label">
              Nom du mois
              <input
                className="field"
                value={label}
                onChange={e => {
                  setLabel(e.target.value)
                  setLabelTouched(true)
                }}
              />
            </label>
          </div>
          <p className="hint">Un revenu qui arrive plus tard (APL, prime…) s’ajoute aussi en cours de mois, depuis l’accueil.</p>
        </div>
      )}

      {step === 2 && (
        <div className="stack">
          <div className="alloc">
            <div className="alloc-row">
              <span>Revenus {eurosShort(incomeCents)}</span>
              <span className={toAllocate < 0 ? 'text-over' : toAllocate === 0 ? 'text-ok' : ''}>
                {toAllocate > 0 ? `${euros(toAllocate)} à répartir` : toAllocate === 0 ? 'Tout est réparti' : `${euros(-toAllocate)} de trop`}
              </span>
            </div>
            <Bar spent={allocated} total={incomeCents} size="sm" />
          </div>
          {hasLast && (
            <button
              type="button"
              className="link-btn"
              onClick={() => setDrafts(ds => ds.map(d => (d.last && !d.amount ? { ...d, amount: toInput(d.last) } : d)))}
            >
              Reprendre les montants du mois dernier
            </button>
          )}
          <div className="draft-list">
            {drafts.map(d => (
              <div key={d.key} className={`draft${d.on ? '' : ' off'}`}>
                <button
                  type="button"
                  className={`check${d.on ? ' on' : ''}`}
                  aria-pressed={d.on}
                  aria-label={d.on ? `Retirer ${d.name} de ce mois` : `Ajouter ${d.name} à ce mois`}
                  onClick={() => patch(d.key, { on: !d.on })}
                >
                  {d.on && <Check size={14} strokeWidth={3} />}
                </button>
                <span className="draft-name">
                  <span className="draft-emoji">{d.emoji}</span>
                  <span>
                    {d.name}
                    {d.last ? <span className="draft-last">le mois dernier : {eurosShort(d.last)}</span> : null}
                    {!d.categoryId && <span className="draft-last">{d.keep ? 'nouvelle, gardée' : 'juste ce mois'}</span>}
                  </span>
                </span>
                <MoneyInput value={d.amount} onChange={v => patch(d.key, { amount: v, on: true })} label={`Budget ${d.name}`} />
              </div>
            ))}
          </div>
          {adding ? (
            <div className="stack card-inset">
              <NameWithEmoji emoji={newEmoji} name={newName} onEmoji={setNewEmoji} onName={setNewName} placeholder="ex. Anniversaire maman" />
              <MoneyInput value={newAmount} onChange={setNewAmount} label="Budget" />
              <RowToggle label="La garder pour les prochains mois" checked={newKeep} onChange={setNewKeep} />
              <div className="grid-2">
                <button type="button" className="btn btn-ghost" onClick={() => setAdding(false)}>Annuler</button>
                <button type="button" className="btn btn-secondary" disabled={!newName.trim()} onClick={addDraft}>Ajouter</button>
              </div>
            </div>
          ) : (
            <button type="button" className="ghost-btn" onClick={() => setAdding(true)}>
              <Plus size={16} /> Ajouter une catégorie pour ce mois
            </button>
          )}
        </div>
      )}

      {step === 3 && (
        <div className="stack">
          {activeRecurring.length ? (
            <>
              <p className="lead">Ces dépenses seront ajoutées tout de suite.</p>
              <div className="list">
                {activeRecurring.map(r => {
                  const cat = s.categories.find(c => c.id === r.category_id)
                  const included = includedCategories.has(r.category_id)
                  const on = included && recurringOn[r.id]
                  return (
                    <button
                      type="button"
                      key={r.id}
                      className={`list-row${included ? '' : ' disabled'}`}
                      disabled={!included}
                      onClick={() => setRecurringOn(m => ({ ...m, [r.id]: !m[r.id] }))}
                    >
                      <span className={`check${on ? ' on' : ''}`}>{on && <Check size={14} strokeWidth={3} />}</span>
                      <span className="row-main">
                        <span className="row-title">{r.name}</span>
                        <span className="row-sub">
                          {cat ? `${cat.emoji} ${cat.name}` : ''}
                          {!included && ' · catégorie pas incluse ce mois-ci'}
                        </span>
                      </span>
                      <span className="row-amount">{euros(r.amount)}</span>
                    </button>
                  )
                })}
              </div>
            </>
          ) : (
            <p className="hint">Aucune dépense récurrente pour l’instant. Tu pourras en ajouter dans l’onglet Plus.</p>
          )}
          <div className="recap">
            <div><span>Mois</span><strong>{label || defaultLabel(start)}</strong></div>
            <div><span>Revenus</span><strong>{euros(incomeCents)}</strong></div>
            <div><span>Réparti</span><strong>{euros(allocated)}</strong></div>
          </div>
        </div>
      )}
    </Sheet>
  )
}
