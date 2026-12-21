import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface Props {
  title: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  tall?: boolean
}

/** Panneau qui monte du bas de l'écran, façon iOS */
export function Sheet({ title, onClose, children, footer, tall }: Props) {
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close.current()
    window.addEventListener('keydown', onKey)
    document.body.classList.add('no-scroll')
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.classList.remove('no-scroll')
    }
  }, [])

  return (
    <div className="sheet-layer" role="dialog" aria-modal="true">
      <div className="sheet-backdrop" onClick={onClose} />
      <div className={`sheet${tall ? ' sheet-tall' : ''}`}>
        <div className="sheet-head">
          <span className="sheet-grip" aria-hidden="true" />
          <h2 className="sheet-title">{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
            <X size={18} />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>
  )
}
