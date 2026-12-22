// Appelée chaque jour par Vercel (voir vercel.json) : une petite requête suffit
// pour que Supabase ne mette pas le projet gratuit en pause après 7 jours sans activité.
export default async function handler(req, res) {
  const env = process.env
  // Accepte aussi l'URL copiée avec /rest/v1/ à la fin
  const url = (env.VITE_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/(\/rest\/v1)?\/*$/, '')
  const key =
    env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    env.VITE_SUPABASE_ANON_KEY ||
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !key) {
    res.status(500).json({ ok: false, error: 'Supabase n’est pas configuré' })
    return
  }

  const r = await fetch(`${url}/rest/v1/rpc/ping`, {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: '{}',
  })
  res.status(r.ok ? 200 : 502).json({ ok: r.ok, status: r.status })
}
