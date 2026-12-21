import type { ReactNode } from 'react'

interface Part {
  key: string
  value: number
  color: string
}

export function Donut({ parts, children }: { parts: Part[]; children: ReactNode }) {
  const total = parts.reduce((a, p) => a + p.value, 0)
  const r = 52
  const c = 2 * Math.PI * r
  const gap = parts.length > 1 ? 2.5 : 0
  let offset = 0
  return (
    <div className="donut">
      <svg viewBox="0 0 140 140" aria-hidden="true">
        <circle cx="70" cy="70" r={r} fill="none" stroke="var(--track)" strokeWidth="16" />
        {total > 0 &&
          parts.map(p => {
            const len = (p.value / total) * c
            const el = (
              <circle
                key={p.key}
                cx="70"
                cy="70"
                r={r}
                fill="none"
                stroke={p.color}
                strokeWidth="16"
                strokeDasharray={`${Math.max(0.5, len - gap)} ${c}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 70 70)"
              />
            )
            offset += len
            return el
          })}
      </svg>
      <div className="donut-center">{children}</div>
    </div>
  )
}
