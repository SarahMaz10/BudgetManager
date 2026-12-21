import { useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'

/** Le code de secours en grand, avec un bouton pour le copier */
export function RecoveryCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false)
  const text = useRef<HTMLSpanElement>(null)

  function selectText() {
    const node = text.current
    const selection = window.getSelection()
    if (!node || !selection) return
    const range = document.createRange()
    range.selectNodeContents(node)
    selection.removeAllRanges()
    selection.addRange(range)
  }

  function copy() {
    navigator.clipboard
      .writeText(code)
      .then(() => {
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      })
      .catch(selectText)
  }

  return (
    <div className="recovery">
      <span ref={text} className="recovery-code">{code}</span>
      <button type="button" className="btn btn-secondary btn-sm" onClick={copy}>
        {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'Copié' : 'Copier'}
      </button>
    </div>
  )
}
