import { useEffect, useState, type ReactNode } from 'react'
import { Banknote, CalendarClock, CreditCard, Landmark, Smartphone } from 'lucide-react'
import { cleanAmount } from '../lib/format'
import { EMOJIS } from '../lib/defaults'

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`toggle${checked ? ' on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  )
}

interface MoneyProps {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  big?: boolean
  autoFocus?: boolean
  label?: string
}

export function MoneyInput({ value, onChange, placeholder = '0', big, autoFocus, label = 'Montant' }: MoneyProps) {
  return (
    <div className={big ? 'money money-big' : 'money'}>
      <input
        aria-label={label}
        inputMode="decimal"
        enterKeyHint="done"
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        autoFocus={autoFocus}
        style={big ? { width: `${Math.max(1, (value || placeholder).length) + 0.4}ch` } : undefined}
        onChange={e => onChange(cleanAmount(e.target.value))}
      />
      <span aria-hidden="true">€</span>
    </div>
  )
}

/** Bouton à deux temps : un premier tap arme, le second confirme */
export function ConfirmButton({ label, confirmLabel, onConfirm, className = 'btn btn-danger-ghost' }: {
  label: ReactNode
  confirmLabel: ReactNode
  onConfirm: () => void
  className?: string
}) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), 3500)
    return () => clearTimeout(t)
  }, [armed])
  return (
    <button type="button" className={`${className}${armed ? ' armed' : ''}`} onClick={() => (armed ? onConfirm() : setArmed(true))}>
      {armed ? confirmLabel : label}
    </button>
  )
}

export interface TileItem {
  id: string
  emoji: string
  name: string
  sub?: string
  tone?: 'over' | 'warn' | 'ok'
  disabled?: boolean
}

export function Tiles({ items, value, onPick }: { items: TileItem[]; value?: string | null; onPick: (id: string) => void }) {
  return (
    <div className="tiles">
      {items.map(it => (
        <button
          type="button"
          key={it.id}
          className={`tile${it.id === value ? ' on' : ''}`}
          disabled={it.disabled}
          aria-pressed={it.id === value}
          onClick={() => onPick(it.id)}
        >
          <span className="tile-emoji">{it.emoji}</span>
          <span className="tile-name">{it.name}</span>
          {it.sub && <span className={`tile-sub${it.tone ? ` is-${it.tone}` : ''}`}>{it.sub}</span>}
        </button>
      ))}
    </div>
  )
}

export function Chips<T extends string>({ options, value, onChange }: {
  options: { value: T; label: string }[]
  value: T | null
  onChange: (v: T) => void
}) {
  return (
    <div className="chips">
      {options.map(o => (
        <button
          type="button"
          key={o.value}
          className={`chip${o.value === value ? ' on' : ''}`}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

const firstGrapheme = (s: string) => {
  const t = s.trim()
  if (!t) return ''
  return [...new Intl.Segmenter('fr', { granularity: 'grapheme' }).segment(t)][0]?.segment ?? ''
}

/** Icône (emoji) + nom, avec une grille d'emojis et le clavier emoji de l'iPhone */
export function NameWithEmoji({ emoji, name, onEmoji, onName, placeholder = 'Nom' }: {
  emoji: string
  name: string
  onEmoji: (e: string) => void
  onName: (n: string) => void
  placeholder?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <div className="name-emoji">
      <div className="name-emoji-row">
        <button type="button" className="emoji-current" onClick={() => setOpen(o => !o)} aria-label="Changer l’icône" aria-expanded={open}>
          {emoji}
        </button>
        <input className="field" value={name} onChange={e => onName(e.target.value)} placeholder={placeholder} aria-label="Nom" />
      </div>
      {open && (
        <div className="emoji-panel">
          <div className="emoji-grid">
            {EMOJIS.map(e => (
              <button
                type="button"
                key={e}
                className={e === emoji ? 'on' : ''}
                onClick={() => {
                  onEmoji(e)
                  setOpen(false)
                }}
              >
                {e}
              </button>
            ))}
          </div>
          <input
            className="field"
            placeholder="Ou choisis n’importe quel emoji au clavier 🙂"
            aria-label="Emoji personnalisé"
            onChange={ev => {
              const g = firstGrapheme(ev.target.value)
              if (g) {
                onEmoji(g)
                ev.target.value = ''
                setOpen(false)
              }
            }}
          />
        </div>
      )}
    </div>
  )
}

export function RowToggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="row-toggle">
      <span className="row-toggle-text">
        <span>{label}</span>
        {hint && <span className="hint">{hint}</span>}
      </span>
      <Toggle checked={checked} onChange={onChange} label={label} />
    </div>
  )
}

const eurParts = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })

/** Montant avec les centimes en plus petit : −29,00 € */
export function Amount({ cents, sign = '', tone }: { cents: number; sign?: '+' | '−' | ''; tone?: 'in' | 'out' | 'move' }) {
  let main = ''
  let decimals = ''
  for (const p of eurParts.formatToParts(Math.abs(cents) / 100)) {
    if (p.type === 'integer' || p.type === 'group') main += p.value
    else if (p.type === 'decimal' || p.type === 'fraction') decimals += p.value
  }
  return (
    <span className={`amount${tone ? ` is-${tone}` : ''}`}>
      {sign}
      {main}
      <small>{decimals}</small>
      {' €'}
    </span>
  )
}

const METHOD_ICONS: Record<string, typeof CreditCard> = {
  Carte: CreditCard,
  'Apple Pay': Smartphone,
  Espèces: Banknote,
  Virement: Landmark,
  Prélèvement: CalendarClock,
}

/** Petite icône du moyen de paiement */
export function MethodIcon({ method }: { method: string | null }) {
  if (!method) return null
  const Icon = METHOD_ICONS[method] ?? CreditCard
  return <Icon size={14} strokeWidth={2.2} aria-hidden="true" />
}
