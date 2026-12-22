import { createClient } from '@supabase/supabase-js'
import { DEMO_KEY } from './demo'

const env = import.meta.env

// Accepte aussi l'URL copiée avec /rest/v1/ à la fin
const url = (env.VITE_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/(\/rest\/v1)?\/*$/, '')
const key =
  env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  env.VITE_SUPABASE_ANON_KEY ||
  env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  env.NEXT_PUBLIC_SUPABASE_ANON_KEY

export const isConfigured = Boolean(url && key)

/** Données gardées dans le navigateur : en local sans clés Supabase, ou dans la version de test (`npm run demo`) */
export const isDemo = env.VITE_DEMO === '1' || (env.DEV && !isConfigured)

export const supabase = createClient(url || 'http://localhost', key || 'non-configure', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'secret-auth' },
})

/** Mode démo : efface tous les comptes et données de test, et repart de zéro */
export function resetDemo() {
  try {
    localStorage.removeItem(DEMO_KEY)
  } catch {
    // rien à effacer
  }
  location.reload()
}
