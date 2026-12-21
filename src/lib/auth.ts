import { isDemo, supabase } from './supabase'
import { demoAuth } from './demo'
import { AuthError, type Account, type AuthApi } from './account'

// Chaque appareil a une session Supabase anonyme ; la base la relie à un compte
// une fois le nom et le code vérifiés (voir supabase/schema.sql).
async function ensureSession() {
  const { data } = await supabase.auth.getSession()
  if (data.session) return
  const { error } = await supabase.auth.signInAnonymously()
  if (error) throw error
}

interface RpcResult {
  ok?: boolean
  error?: string
  signed_out?: boolean
}

async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  await ensureSession()
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw error
  const result = data as (RpcResult & T) | null
  if (result?.ok === false) throw new AuthError(result.error ?? 'Ça n’a pas marché.', Boolean(result.signed_out))
  return result as T
}

interface WithAccount {
  account: Account
  recovery_code: string
}

const supabaseAuth: AuthApi = {
  async restore() {
    await ensureSession()
    const { data, error } = await supabase.rpc('me')
    if (error) throw error
    return (data as Account | null) ?? null
  },
  async createAccount(name, pin) {
    const r = await call<WithAccount>('create_account', { p_name: name, p_pin: pin })
    return { account: r.account, recoveryCode: r.recovery_code }
  },
  async login(name, pin) {
    return (await call<WithAccount>('login', { p_name: name, p_pin: pin })).account
  },
  async verifyPin(pin) {
    await call('verify_pin', { p_pin: pin })
  },
  async setPin(pin) {
    return (await call<{ pin_length: number }>('set_pin', { p_pin: pin })).pin_length
  },
  async resetPin(name, recoveryCode, newPin) {
    const r = await call<WithAccount>('reset_pin', { p_name: name, p_recovery: recoveryCode, p_new_pin: newPin })
    return { account: r.account, recoveryCode: r.recovery_code }
  },
  async newRecoveryCode() {
    return (await call<{ recovery_code: string }>('new_recovery_code')).recovery_code
  },
  async logout() {
    await call('logout')
  },
}

export const auth: AuthApi = isDemo ? demoAuth : supabaseAuth

export function authMessage(e: unknown) {
  if (e instanceof AuthError) return e.message
  const msg = (e as { message?: string })?.message ?? ''
  if (/fetch|network|load failed/i.test(msg)) return 'Pas de connexion internet.'
  if (/anonymous/i.test(msg)) return 'Active « Allow anonymous sign-ins » dans Supabase (voir le guide d’installation).'
  return msg || 'Ça n’a pas marché.'
}
