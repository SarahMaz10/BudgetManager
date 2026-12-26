// Petites préférences gardées sur le téléphone (pas besoin de les synchroniser)
const KEY = 'secret-prefs'

interface Prefs {
  lastCategory?: string
  lastMethod?: string
  lastBackup?: string
  /** Le dernier nom connecté sur cet appareil, pour pré-remplir la connexion */
  lastName?: string
  /** Minutes avant de redemander Face ID ou le code (voir relock.ts) */
  relockAfter?: number
  /** La liste de choses à faire à l'accueil (oui par défaut) */
  todosOnHome?: boolean
}

export function getPrefs(): Prefs {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') as Prefs
  } catch {
    return {}
  }
}

export function setPrefs(patch: Partial<Prefs>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...getPrefs(), ...patch }))
  } catch {
    // stockage indisponible : on s'en passe
  }
}
