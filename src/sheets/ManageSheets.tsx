import { useState } from 'react'
import { ArrowDown, ArrowUp, Check, ChevronRight, Plus } from 'lucide-react'
import { Sheet } from '../components/Sheet'
import { Chips, ConfirmButton, MoneyInput, NameWithEmoji, RowToggle, Tiles } from '../components/ui'
import { deleteRow, insertRow, updateRow, useData } from '../lib/store'
import { attempt, closeSheet, openSheet, toast } from '../lib/ui'
import { activeCategories, byPosition, pendingRefunds } from '../lib/selectors'
import { dayMonth, euros, parseEuros, toInput, todayISO } from '../lib/format'
import { PAYMENT_METHODS } from '../lib/defaults'
import type { Category, Recurring, Shortcut } from '../lib/types'

/* ---------- Catégories de base ---------- */

export function CategoriesSheet() {
  const s = useData()
  const active = activeCategories(s)
  const archived = s.categories.filter(c => c.archived).sort(byPosition)

  // Échange la position de deux catégories voisines
  async function swap(i: number, j: number) {
    const a = active[i]
    const b = active[j]
    if (!a || !b) return
    await attempt(async () => {
      await updateRow('categories', a.id, { position: j })
      await updateRow('categories', b.id, { position: i })
    })
  }

  async function normalizeThenSwap(i: number, j: number) {
    // les positions peuvent être en double : on les remet à plat avant d'échanger
    if (active.some((c, k) => c.position !== k)) {
      await attempt(() => Promise.all(active.map((c, k) => (c.position !== k ? updateRow('categories', c.id, { position: k }) : null))))
    }
    await swap(i, j)
  }

  return (
    <Sheet
      title="Catégories de base"
      onClose={closeSheet}
      footer={
        <button type="button" className="btn btn-primary" onClick={() => openSheet({ type: 'category' })}>
          <Plus size={16} /> Nouvelle catégorie
        </button>
      }
    >
      <p className="hint">Elles sont proposées à chaque nouveau mois. Les changer ne modifie pas les mois passés.</p>
      <div className="list">
        {active.map((c, i) => (
          <div className="list-row with-actions" key={c.id}>
            <button type="button" className="row-hit" onClick={() => openSheet({ type: 'category', categoryId: c.id })}>
              <span className="row-emoji">{c.emoji}</span>
              <span className="row-main">
                <span className="row-title">{c.name}</span>
                {c.is_savings && <span className="row-sub">Catégorie épargne</span>}
              </span>
            </button>
            <span className="row-actions">
              <button type="button" className="icon-btn" disabled={i === 0} onClick={() => void normalizeThenSwap(i, i - 1)} aria-label={`Monter ${c.name}`}>
                <ArrowUp size={16} />
              </button>
              <button type="button" className="icon-btn" disabled={i === active.length - 1} onClick={() => void normalizeThenSwap(i, i + 1)} aria-label={`Descendre ${c.name}`}>
                <ArrowDown size={16} />
              </button>
            </span>
          </div>
        ))}
      </div>
      {archived.length > 0 && (
        <>
          <h3 className="sub-title">Plus proposées</h3>
          <div className="list">
            {archived.map(c => (
              <button type="button" className="list-row" key={c.id} onClick={() => openSheet({ type: 'category', categoryId: c.id })}>
                <span className="row-emoji dim">{c.emoji}</span>
                <span className="row-main"><span className="row-title muted">{c.name}</span></span>
                <ChevronRight size={16} className="muted" />
              </button>
            ))}
          </div>
        </>
      )}
    </Sheet>
  )
}

export function CategorySheet({ categoryId }: { categoryId?: string }) {
  const category = useData(s => (categoryId ? s.categories.find(c => c.id === categoryId) : undefined))
  if (categoryId && !category) {
    return (
      <Sheet title="Catégorie" onClose={closeSheet}>
        <p className="muted">Cette catégorie n’existe plus.</p>
      </Sheet>
    )
  }
  return <CategoryForm category={category} />
}

function CategoryForm({ category }: { category?: Category }) {
  const count = useData(s => s.categories.length)
  const [emoji, setEmoji] = useState(category?.emoji ?? '🛍️')
  const [name, setName] = useState(category?.name ?? '')
  const [isSavings, setIsSavings] = useState(category?.is_savings ?? false)
  const [busy, setBusy] = useState(false)

  async function save() {
    if (!name.trim()) return
    const row = { name: name.trim(), emoji, is_savings: isSavings }
    setBusy(true)
    const ok = await attempt(() => (category ? updateRow('categories', category.id, row) : insertRow('categories', { ...row, position: count })))
    setBusy(false)
    if (ok) {
      toast(category ? 'Catégorie modifiée' : 'Catégorie ajoutée')
      closeSheet()
    }
  }

  async function toggleArchive() {
    if (!category) return
    const ok = await attempt(() => updateRow('categories', category.id, { archived: !category.archived }))
    if (ok) {
      toast(category.archived ? 'Catégorie de nouveau proposée' : 'Elle ne sera plus proposée')
      closeSheet()
    }
  }

  return (
    <Sheet
      title={category ? 'Modifier la catégorie' : 'Nouvelle catégorie'}
      onClose={closeSheet}
      footer={
        <button type="button" className="btn btn-primary" disabled={busy || !name.trim()} onClick={() => void save()}>
          Enregistrer
        </button>
      }
    >
      <NameWithEmoji emoji={emoji} name={name} onEmoji={setEmoji} onName={setName} placeholder="ex. Restaurants" />
      <RowToggle
        label="Catégorie épargne"
        hint="Ses dépenses peuvent alimenter un objectif d’épargne."
        checked={isSavings}
        onChange={setIsSavings}
      />
      {category && (
        <button type="button" className="btn btn-ghost" onClick={() => void toggleArchive()}>
          {category.archived ? 'La proposer de nouveau chaque mois' : 'Ne plus la proposer chaque mois'}
        </button>
      )}
    </Sheet>
  )
}

/* ---------- Choix d'une catégorie de base, partagé par récurrentes et raccourcis ---------- */

function CategoryPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const categories = activeCategories(useData())
  return <Tiles items={categories.map(c => ({ id: c.id, emoji: c.emoji, name: c.name }))} value={value} onPick={onChange} />
}

/* ---------- Dépenses récurrentes ---------- */

export function RecurringListSheet() {
  const s = useData()
  const items = [...s.recurring].sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  const total = items.filter(r => r.active).reduce((a, r) => a + r.amount, 0)
  return (
    <Sheet
      title="Dépenses récurrentes"
      onClose={closeSheet}
      footer={
        <button type="button" className="btn btn-primary" onClick={() => openSheet({ type: 'recurring' })}>
          <Plus size={16} /> Nouvelle dépense récurrente
        </button>
      }
    >
      <p className="hint">Ajoutées automatiquement à chaque nouveau mois (loyer, abonnements…).</p>
      {items.length ? (
        <>
          <div className="list">
            {items.map(r => {
              const cat = s.categories.find(c => c.id === r.category_id)
              return (
                <button type="button" className="list-row" key={r.id} onClick={() => openSheet({ type: 'recurring', recurringId: r.id })}>
                  <span className={`row-emoji${r.active ? '' : ' dim'}`}>{cat?.emoji ?? '🔁'}</span>
                  <span className="row-main">
                    <span className={`row-title${r.active ? '' : ' muted'}`}>{r.name}</span>
                    <span className="row-sub">{[cat?.name, r.payment_method, r.active ? null : 'en pause'].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="row-amount">{euros(r.amount)}</span>
                </button>
              )
            })}
          </div>
          <p className="hint right">Total par mois : {euros(total)}</p>
        </>
      ) : (
        <p className="empty-note">Aucune pour l’instant.</p>
      )}
    </Sheet>
  )
}

export function RecurringSheet({ recurringId }: { recurringId?: string }) {
  const item = useData(s => (recurringId ? s.recurring.find(r => r.id === recurringId) : undefined))
  if (recurringId && !item) {
    return (
      <Sheet title="Dépense récurrente" onClose={closeSheet}>
        <p className="muted">Elle n’existe plus.</p>
      </Sheet>
    )
  }
  return <RecurringForm item={item} />
}

function RecurringForm({ item }: { item?: Recurring }) {
  const firstCategory = useData(s => activeCategories(s)[0]?.id ?? '')
  const [name, setName] = useState(item?.name ?? '')
  const [amount, setAmount] = useState(toInput(item?.amount))
  const [categoryId, setCategoryId] = useState(item?.category_id ?? firstCategory)
  const [method, setMethod] = useState(item?.payment_method ?? 'Prélèvement')
  const [active, setActive] = useState(item?.active ?? true)
  const [busy, setBusy] = useState(false)
  const cents = parseEuros(amount) ?? 0
  const canSave = Boolean(name.trim() && cents && categoryId)

  async function save() {
    if (!canSave) return
    const row = { name: name.trim(), amount: cents, category_id: categoryId, payment_method: method, active }
    setBusy(true)
    const ok = await attempt(() => (item ? updateRow('recurring', item.id, row) : insertRow('recurring', row)))
    setBusy(false)
    if (ok) {
      toast(item ? 'Modifiée' : 'Elle sera ajoutée à chaque nouveau mois')
      closeSheet()
    }
  }

  async function remove() {
    if (!item) return
    const ok = await attempt(() => deleteRow('recurring', item.id))
    if (ok) closeSheet()
  }

  return (
    <Sheet
      title={item ? 'Dépense récurrente' : 'Nouvelle dépense récurrente'}
      onClose={closeSheet}
      footer={
        <button type="button" className="btn btn-primary" disabled={!canSave || busy} onClick={() => void save()}>
          Enregistrer
        </button>
      }
    >
      <div className="grid-2">
        <label className="field-label">
          Nom
          <input className="field" value={name} onChange={e => setName(e.target.value)} placeholder="ex. Netflix" />
        </label>
        <label className="field-label">
          Montant
          <MoneyInput value={amount} onChange={setAmount} />
        </label>
      </div>
      <p className="label">Catégorie</p>
      <CategoryPicker value={categoryId} onChange={setCategoryId} />
      <p className="label">Paiement</p>
      <Chips options={PAYMENT_METHODS.map(m => ({ value: m, label: m }))} value={method} onChange={setMethod} />
      <RowToggle label="Active" hint="En pause, elle n’est plus ajoutée aux nouveaux mois." checked={active} onChange={setActive} />
      {item && <ConfirmButton label="Supprimer" confirmLabel="Touche encore pour supprimer" onConfirm={() => void remove()} />}
    </Sheet>
  )
}

/* ---------- Raccourcis ---------- */

export function ShortcutListSheet() {
  const s = useData()
  const items = [...s.shortcuts].sort(byPosition)
  return (
    <Sheet
      title="Raccourcis"
      onClose={closeSheet}
      footer={
        <button type="button" className="btn btn-primary" onClick={() => openSheet({ type: 'shortcut' })}>
          <Plus size={16} /> Nouveau raccourci
        </button>
      }
    >
      <p className="hint">Tes dépenses habituelles, ajoutées en un tap depuis l’accueil.</p>
      {items.length ? (
        <div className="list">
          {items.map(sc => {
            const cat = s.categories.find(c => c.id === sc.category_id)
            return (
              <button type="button" className="list-row" key={sc.id} onClick={() => openSheet({ type: 'shortcut', shortcutId: sc.id })}>
                <span className="row-emoji">{sc.emoji}</span>
                <span className="row-main">
                  <span className="row-title">{sc.label}</span>
                  <span className="row-sub">{[cat ? `${cat.emoji} ${cat.name}` : null, sc.payment_method].filter(Boolean).join(' · ')}</span>
                </span>
                <span className="row-amount">{euros(sc.amount)}</span>
              </button>
            )
          })}
        </div>
      ) : (
        <p className="empty-note">Aucun raccourci pour l’instant.</p>
      )}
    </Sheet>
  )
}

export function ShortcutSheet({ shortcutId }: { shortcutId?: string }) {
  const item = useData(s => (shortcutId ? s.shortcuts.find(r => r.id === shortcutId) : undefined))
  if (shortcutId && !item) {
    return (
      <Sheet title="Raccourci" onClose={closeSheet}>
        <p className="muted">Ce raccourci n’existe plus.</p>
      </Sheet>
    )
  }
  return <ShortcutForm item={item} />
}

function ShortcutForm({ item }: { item?: Shortcut }) {
  const s = useData()
  const [emoji, setEmoji] = useState(item?.emoji ?? '☕')
  const [label, setLabel] = useState(item?.label ?? '')
  const [amount, setAmount] = useState(toInput(item?.amount))
  const [categoryId, setCategoryId] = useState(item?.category_id ?? activeCategories(s)[0]?.id ?? '')
  const [method, setMethod] = useState(item?.payment_method ?? 'Carte')
  const [busy, setBusy] = useState(false)
  const cents = parseEuros(amount) ?? 0
  const canSave = Boolean(label.trim() && cents && categoryId)

  async function save() {
    if (!canSave) return
    const row = { emoji, label: label.trim(), amount: cents, category_id: categoryId, payment_method: method }
    setBusy(true)
    const ok = await attempt(() => (item ? updateRow('shortcuts', item.id, row) : insertRow('shortcuts', { ...row, position: s.shortcuts.length })))
    setBusy(false)
    if (ok) {
      toast(item ? 'Raccourci modifié' : 'Raccourci ajouté à l’accueil')
      closeSheet()
    }
  }

  async function remove() {
    if (!item) return
    const ok = await attempt(() => deleteRow('shortcuts', item.id))
    if (ok) closeSheet()
  }

  return (
    <Sheet
      title={item ? 'Raccourci' : 'Nouveau raccourci'}
      onClose={closeSheet}
      footer={
        <button type="button" className="btn btn-primary" disabled={!canSave || busy} onClick={() => void save()}>
          Enregistrer
        </button>
      }
    >
      <NameWithEmoji emoji={emoji} name={label} onEmoji={setEmoji} onName={setLabel} placeholder="ex. Café" />
      <label className="field-label">
        Montant
        <MoneyInput value={amount} onChange={setAmount} />
      </label>
      <p className="label">Catégorie</p>
      <CategoryPicker value={categoryId} onChange={setCategoryId} />
      <p className="label">Paiement</p>
      <Chips options={PAYMENT_METHODS.map(m => ({ value: m, label: m }))} value={method} onChange={setMethod} />
      {item && <ConfirmButton label="Supprimer le raccourci" confirmLabel="Touche encore pour supprimer" onConfirm={() => void remove()} />}
    </Sheet>
  )
}

/* ---------- Remboursements ---------- */

export function RefundsSheet() {
  const s = useData()
  const pending = pendingRefunds(s).sort((a, b) => b.spent_on.localeCompare(a.spent_on))
  const done = s.expenses
    .filter(e => e.refund_amount && e.refunded_on)
    .sort((a, b) => (b.refunded_on ?? '').localeCompare(a.refunded_on ?? ''))
    .slice(0, 10)
  const owed = pending.reduce((a, e) => a + (e.refund_amount ?? 0), 0)
  const budgetOf = (id: string) => s.budgets.find(b => b.id === id)

  async function markRefunded(id: string, refunded: boolean) {
    const ok = await attempt(() => updateRow('expenses', id, { refunded_on: refunded ? todayISO() : null }))
    if (ok && refunded) {
      toast('Remboursement noté', { undo: () => void attempt(() => updateRow('expenses', id, { refunded_on: null })) })
    }
  }

  return (
    <Sheet title="Remboursements" onClose={closeSheet}>
      <div className="goal-hero">
        <span className="stat-k">On te doit</span>
        <span className="goal-amount">{euros(owed)}</span>
      </div>
      <p className="hint">Quand on te rembourse, la dépense ne compte plus que pour ce qu’elle t’a vraiment coûté.</p>
      {pending.length ? (
        <div className="list">
          {pending.map(e => {
            const b = budgetOf(e.budget_id)
            return (
              <div className="list-row with-actions" key={e.id}>
                <button type="button" className="row-hit" onClick={() => openSheet({ type: 'expense', expenseId: e.id })}>
                  <span className="row-emoji">{b?.emoji ?? '💸'}</span>
                  <span className="row-main">
                    <span className="row-title">{e.refund_from || 'Quelqu’un'} · {euros(e.refund_amount ?? 0)}</span>
                    <span className="row-sub">{[e.note || b?.name, dayMonth(e.spent_on)].filter(Boolean).join(' · ')}</span>
                  </span>
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => void markRefunded(e.id, true)}>
                  <Check size={14} /> Remboursé
                </button>
              </div>
            )
          })}
        </div>
      ) : (
        <p className="empty-note">Personne ne te doit rien 🎉</p>
      )}
      {done.length > 0 && (
        <>
          <h3 className="sub-title">Derniers remboursements</h3>
          <div className="list">
            {done.map(e => (
              <div className="list-row with-actions" key={e.id}>
                <span className="row-main">
                  <span className="row-title">{e.refund_from || 'Quelqu’un'} · {euros(e.refund_amount ?? 0)}</span>
                  <span className="row-sub">Remboursé le {dayMonth(e.refunded_on ?? e.spent_on)}</span>
                </span>
                <button type="button" className="link-btn" onClick={() => void markRefunded(e.id, false)}>
                  Annuler
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </Sheet>
  )
}
