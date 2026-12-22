import { create } from 'zustand'
import { auth, authMessage } from './auth'
import { resetData } from './store'
import { setPrefs } from './prefs'
import { useUi } from './ui'
import type { Account } from './account'

interface SessionState {
  /** undefined : on vérifie encore ; null : aucun compte sur cet appareil */
  account: Account | null | undefined
  /** L'appli demande Face ID ou le code à chaque ouverture */
  locked: boolean
  error: string | null
}

export const useSession = create<SessionState>(() => ({ account: undefined, locked: true, error: null }))

export async function restoreSession() {
  useSession.setState({ account: undefined, error: null })
  try {
    const account = await auth.restore()
    useSession.setState({ account, locked: true })
  } catch (e) {
    useSession.setState({ error: authMessage(e) })
  }
}

/** Après une connexion, une création de compte ou un nouveau code : on entre sans redemander le code */
export function signedIn(account: Account) {
  setPrefs({ lastName: account.name })
  useSession.setState({ account, locked: false, error: null })
}

export const lockApp = () => useSession.setState(s => (s.account ? { locked: true } : {}))
export const unlockApp = () => useSession.setState({ locked: false })

export function updateAccount(patch: Partial<Account>) {
  useSession.setState(s => (s.account ? { account: { ...s.account, ...patch } } : {}))
}

/** Le compte n'est plus relié à cet appareil (déconnecté ailleurs) */
export function signedOutHere() {
  resetData()
  // Le prochain compte connecté repart de l'accueil, sans panneau ouvert
  useUi.setState({ tab: 'home', stack: [] })
  useSession.setState({ account: null, locked: true })
}

export async function signOutDevice() {
  try {
    await auth.logout()
  } catch {
    // hors connexion : on déconnecte quand même l'appli
  }
  signedOutHere()
}
