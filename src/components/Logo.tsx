/** Les billets de l'icône de l'appli, en petit */
export function Logo({ size = 72 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 1024 1024" aria-hidden="true" className="logo">
      <defs>
        <radialGradient id="lg-bg" cx="50%" cy="28%" r="85%">
          <stop offset="0" stopColor="#1D2D66" />
          <stop offset=".55" stopColor="#0C1330" />
          <stop offset="1" stopColor="#060914" />
        </radialGradient>
        <linearGradient id="lg-green" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4BE3AA" />
          <stop offset="1" stopColor="#1C9C70" />
        </linearGradient>
        <linearGradient id="lg-blue" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6E9BFF" />
          <stop offset="1" stopColor="#2F5BD6" />
        </linearGradient>
        <linearGradient id="lg-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F3D69A" />
          <stop offset="1" stopColor="#C9A25A" />
        </linearGradient>
      </defs>
      <rect width="1024" height="1024" rx="230" fill="url(#lg-bg)" />
      <g transform="rotate(-14 512 540)">
        <rect x="182" y="330" width="660" height="380" rx="44" fill="url(#lg-green)" />
        <rect x="214" y="362" width="596" height="316" rx="28" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="6" />
      </g>
      <g transform="rotate(8 512 560)">
        <rect x="182" y="380" width="660" height="380" rx="44" fill="url(#lg-blue)" />
        <rect x="214" y="412" width="596" height="316" rx="28" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="6" />
        <circle cx="512" cy="570" r="104" fill="url(#lg-gold)" />
        <path d="M552 515a62 62 0 1 0 0 110" fill="none" stroke="#1C1406" strokeWidth="22" strokeLinecap="round" />
        <path d="M448 552h82M448 590h72" stroke="#1C1406" strokeWidth="18" strokeLinecap="round" />
      </g>
    </svg>
  )
}
