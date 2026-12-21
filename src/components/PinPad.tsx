import { useEffect, useRef, type ReactNode } from 'react'
import { Delete } from 'lucide-react'

interface Props {
  value: string
  onChange: (value: string) => void
  maxLength?: number
  /** Nombre de points affichés ; par défaut ils suivent la saisie, de 4 à maxLength */
  dots?: number
  disabled?: boolean
  /** Change de valeur pour faire trembler les points (code faux) */
  shake?: number
  /** Touche en bas à gauche, par exemple Face ID */
  leftKey?: ReactNode
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

/** Pavé numérique façon iPhone ; marche aussi au clavier sur ordinateur */
export function PinPad({ value, onChange, maxLength = 6, dots, disabled, shake = 0, leftKey }: Props) {
  const latest = useRef({ value, onChange, maxLength, disabled })
  latest.current = { value, onChange, maxLength, disabled }

  const add = (digit: string) => {
    const s = latest.current
    if (!s.disabled && s.value.length < s.maxLength) s.onChange(s.value + digit)
  }
  const remove = () => {
    const s = latest.current
    if (!s.disabled && s.value) s.onChange(s.value.slice(0, -1))
  }

  // Abonné une seule fois : add et remove lisent toujours les dernières valeurs via latest
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if (/^\d$/.test(e.key)) add(e.key)
      else if (e.key === 'Backspace') remove()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const count = dots ?? Math.min(maxLength, Math.max(4, value.length))

  return (
    <div className="pin">
      <div key={shake} className={`pin-dots${shake ? ' shake' : ''}`} role="status" aria-label={`${value.length} chiffre(s) saisi(s)`}>
        {Array.from({ length: count }, (_, i) => (
          <span key={i} className={i < value.length ? 'on' : ''} />
        ))}
      </div>
      <div className="pin-keys">
        {DIGITS.map(d => (
          <button key={d} type="button" className="pin-key" disabled={disabled} onClick={() => add(d)}>
            {d}
          </button>
        ))}
        <span className="pin-slot">{leftKey}</span>
        <button type="button" className="pin-key" disabled={disabled} onClick={() => add('0')}>
          0
        </button>
        <button type="button" className="pin-key pin-ghost" disabled={disabled || !value} onClick={remove} aria-label="Effacer le dernier chiffre">
          <Delete size={26} />
        </button>
      </div>
    </div>
  )
}
