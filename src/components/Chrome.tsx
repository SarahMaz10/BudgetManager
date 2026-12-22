import { Ellipsis, House, PiggyBank, Plus, ReceiptText } from 'lucide-react'
import { dismissToast, openSheet, setTab, useUi, type Tab } from '../lib/ui'
import { useData } from '../lib/store'
import { currentPeriod } from '../lib/selectors'

const TABS: { id: Tab; label: string; Icon: typeof House }[] = [
  { id: 'home', label: 'Accueil', Icon: House },
  { id: 'expenses', label: 'Historique', Icon: ReceiptText },
  { id: 'savings', label: 'Épargne', Icon: PiggyBank },
  { id: 'more', label: 'Plus', Icon: Ellipsis },
]

export function TabBar() {
  const tab = useUi(s => s.tab)
  const hasPeriod = useData(s => Boolean(currentPeriod(s.periods)))

  const button = ({ id, label, Icon }: (typeof TABS)[number]) => (
    <button
      key={id}
      type="button"
      className={`tab${tab === id ? ' on' : ''}`}
      aria-current={tab === id ? 'page' : undefined}
      onClick={() => setTab(id)}
    >
      <Icon size={22} strokeWidth={tab === id ? 2.4 : 1.9} />
      <span>{label}</span>
    </button>
  )

  return (
    <nav className="tabbar" aria-label="Navigation">
      <div className="tabbar-inner">
        {TABS.slice(0, 2).map(button)}
        <button
          type="button"
          className="fab"
          aria-label={hasPeriod ? 'Ajouter une dépense' : 'Commencer un mois'}
          onClick={() => openSheet(hasPeriod ? { type: 'expense' } : { type: 'newMonth' })}
        >
          <Plus size={28} strokeWidth={2.6} />
        </button>
        {TABS.slice(2).map(button)}
      </div>
    </nav>
  )
}

export function ToastHost() {
  const t = useUi(s => s.toast)
  if (!t) return null
  return (
    <div className={`toast${t.kind === 'error' ? ' toast-error' : ''}`} role="status" key={t.id}>
      <span>{t.text}</span>
      {t.undo && (
        <button
          type="button"
          onClick={() => {
            t.undo?.()
            dismissToast()
          }}
        >
          Annuler
        </button>
      )}
    </div>
  )
}
