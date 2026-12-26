// Quand redemander Face ID ou le code : un délai compté depuis la dernière utilisation, réglé sur chaque appareil
import { getPrefs } from './prefs'

const KEY = 'secret-last-use'
const MINUTE = 60_000
const NEVER = -1

/** En minutes */
export const RELOCK_DEFAULT = 30
export const RELOCK_CHOICES = [
  { value: 0, label: 'À chaque ouverture' },
  { value: 15, label: 'Après 15 min' },
  { value: 30, label: 'Après 30 min' },
  { value: 60, label: 'Après 1 heure' },
  { value: NEVER, label: 'Jamais' },
]

export const relockAfter = () => getPrefs().relockAfter ?? RELOCK_DEFAULT

interface LastUse {
  accountId: string
  at: number
}

// Copie en mémoire : le délai marche aussi quand le navigateur refuse le stockage
let memory: LastUse | null = null

function lastUse(): LastUse | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null') as LastUse | null
  } catch {
    return memory
  }
}

/** À n'appeler que si l'appli est déverrouillée : c'est ce qui permet de rentrer sans Face ID ensuite */
export function markUse(accountId: string) {
  memory = { accountId, at: Date.now() }
  try {
    localStorage.setItem(KEY, JSON.stringify(memory))
  } catch {
    // stockage indisponible : Face ID ou le code seront demandés à la prochaine ouverture
  }
}

export function forgetUse() {
  memory = null
  try {
    localStorage.removeItem(KEY)
  } catch {
    // rien à effacer
  }
}

/** Faut-il redemander Face ID ou le code ? `launch` : l'appli vient de démarrer, au lieu de revenir de l'arrière-plan */
export function mustLock(accountId: string, launch: boolean) {
  const last = lastUse()
  if (last?.accountId !== accountId) return true
  const delay = relockAfter()
  if (delay === NEVER) return false
  const away = Date.now() - last.at
  // L'heure du téléphone a reculé : on ne peut pas se fier au délai
  if (!(away >= 0)) return true
  // "À chaque ouverture" laisse une minute pour passer d'une appli à l'autre
  if (delay === 0) return launch || away > MINUTE
  return away > delay * MINUTE
}
