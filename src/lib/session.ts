import { create } from 'zustand'
import { auth, authMessage } from './auth'
import { resetData } from './store'
import { setPrefs } from './prefs'
import { forgetUse, markUse, mustLock } from './relock'
import { useUi } from './ui'
import type { Account } from './account'

interface SessionState {
  /** undefined : on vérifie encore ; null : aucun compte sur cet appareil */
  account: Account | null | undefined
  /** L'appli demande Face ID ou le code, une fois passé le délai choisi dans Plus › Sécurité */
  locked: boolean
  error: string | null
}

export const useSession = create<SessionState>(() => ({ account: undefined, locked: true, error: null }))

export async function restoreSession() {
  useSession.setState({ account: undefined, error: null })
  try {
    const account = await auth.restore()
    useSession.setState({ account, locked: !account || mustLock(account.id, true) })
  } catch (e) {
    useSession.setState({ error: authMessage(e) })
  }
}

/** Après une connexion, une création de compte ou un nouveau code : on entre sans redemander le code */
export function signedIn(account: Account) {
  setPrefs({ lastName: account.name })
  markUse(account.id)
  useSession.setState({ account, locked: false, error: null })
}

const lockApp = () => useSession.setState(s => (s.account ? { locked: true } : {}))
export function unlockApp() {
  const { account } = useSession.getState()
  if (account) markUse(account.id)
  useSession.setState({ locked: false })
}

/** L'appli passe en arrière-plan : le délai avant de la verrouiller part de maintenant */
export function leaveApp() {
  const { account, locked } = useSession.getState()
  if (account && !locked) markUse(account.id)
}

/** L'appli revient au premier plan */
export function resumeApp() {
  const { account, locked } = useSession.getState()
  if (account && !locked && mustLock(account.id, false)) lockApp()
}

export function updateAccount(patch: Partial<Account>) {
  useSession.setState(s => (s.account ? { account: { ...s.account, ...patch } } : {}))
}

/** Le compte n'est plus relié à cet appareil (déconnecté ailleurs) */
export function signedOutHere() {
  resetData()
  forgetUse()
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
