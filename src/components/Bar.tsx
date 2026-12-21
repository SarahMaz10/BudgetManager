import { eurosShort } from '../lib/format'

interface Props {
  spent: number
  total: number
  /** "lg" : barre épaisse avec les montants ; "sm" : fine, sans texte */
  size?: 'lg' | 'sm'
  tone?: 'budget' | 'goal'
}

/** Barre de progression : remplie par ce qui est dépensé (ou épargné), sur le total prévu */
export function Bar({ spent, total, size = 'lg', tone = 'budget' }: Props) {
  const pct = total > 0 ? (spent / total) * 100 : spent > 0 ? 101 : 0
  const state = tone === 'goal' ? (pct >= 100 ? 'done' : 'goal') : pct > 100 ? 'over' : pct >= 85 ? 'warn' : 'ok'
  const width = Math.min(100, Math.max(0, pct))
  const inside = width >= 34
  const showTotal = size === 'lg' && width < 68 && total > 0

  return (
    <div
      className={`bar bar-${size} is-${state}`}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={Math.max(total, 0) / 100}
      aria-valuenow={Math.max(spent, 0) / 100}
    >
      <div className="bar-fill" style={{ width: `${width}%` }}>
        {size === 'lg' && inside && <span className="bar-label">{eurosShort(spent)}</span>}
      </div>
      {size === 'lg' && !inside && spent > 0 && (
        <span className="bar-label bar-label-out" style={{ left: `calc(${width}% + 8px)` }}>
          {eurosShort(spent)}
        </span>
      )}
      {showTotal && <span className="bar-total">/ {eurosShort(total)}</span>}
    </div>
  )
}
