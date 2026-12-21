import { useState } from 'react'
import { Check, Plus } from 'lucide-react'
import { NameWithEmoji } from '../components/ui'
import { insertRow, insertRows, saveSettings } from '../lib/store'
import { useSession } from '../lib/session'
import { attempt, openSheet } from '../lib/ui'
import { SUGGESTED, type SuggestedCategory } from '../lib/defaults'

/** Premier lancement d'un compte : catégories de base, puis le premier mois */
export function Onboarding() {
  const name = useSession(s => s.account?.name ?? '')
  const [cats, setCats] = useState<SuggestedCategory[]>(SUGGESTED)
  const [emoji, setEmoji] = useState('✨')
  const [custom, setCustom] = useState('')
  const [busy, setBusy] = useState(false)

  const chosen = cats.filter(c => c.on)

  function addCustom() {
    if (!custom.trim()) return
    setCats(cs => [...cs, { name: custom.trim(), emoji, on: true }])
    setCustom('')
  }

  async function finish() {
    setBusy(true)
    const ok = await attempt(async () => {
      await insertRows('categories', chosen.map((c, i) => ({ name: c.name, emoji: c.emoji, is_savings: Boolean(c.savings), position: i })))
      await insertRow('goals', { name: 'Mon épargne', emoji: '🐷', position: 0 })
      // En dernier : l'appli considère l'installation terminée dès que les réglages existent
      await saveSettings({ display_name: name })
    })
    setBusy(false)
    if (ok) openSheet({ type: 'newMonth' })
  }

  return (
    <div className="onboarding">
      <p className="eyebrow">Bienvenue {name}</p>
      <h1 className="page-title">Tes catégories de base</h1>
      <p className="muted">Elles te seront proposées chaque mois. Tu pourras en ajouter, les renommer ou changer leur icône quand tu veux.</p>

      <div className="pick-grid">
        {cats.map((c, i) => (
          <button
            type="button"
            key={`${c.name}-${i}`}
            className={`pick${c.on ? ' on' : ''}`}
            aria-pressed={c.on}
            onClick={() => setCats(cs => cs.map((x, j) => (j === i ? { ...x, on: !x.on } : x)))}
          >
            <span className="pick-emoji">{c.emoji}</span>
            <span className="pick-name">{c.name}</span>
            {c.on && <Check size={14} strokeWidth={3} className="pick-check" />}
          </button>
        ))}
      </div>

      <div className="card-inset stack">
        <p className="label">Une autre catégorie ?</p>
        <NameWithEmoji emoji={emoji} name={custom} onEmoji={setEmoji} onName={setCustom} placeholder="ex. Coiffeur" />
        <button type="button" className="btn btn-secondary" disabled={!custom.trim()} onClick={addCustom}>
          <Plus size={16} /> Ajouter
        </button>
      </div>

      <div className="onboarding-foot single">
        <button type="button" className="btn btn-primary" disabled={busy || chosen.length === 0} onClick={() => void finish()}>
          C’est parti ({chosen.length})
        </button>
      </div>
    </div>
  )
}
