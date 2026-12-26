const eur = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })
const eurRound = new Intl.NumberFormat('fr-FR', {
  style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 0,
})

/** 123456 centimes → "1 234,56 €" */
export const euros = (cents: number) => eur.format(cents / 100)

/** Sans décimales quand le montant est rond → "200 €" */
export const eurosShort = (cents: number) => (cents % 100 === 0 ? eurRound : eur).format(cents / 100)

/** Arrondi à l'euro, pour les graphiques → "1 235 €" */
export const eurosRound = (cents: number) => eurRound.format(Math.round(cents / 100))

/** "12,5" → 1250 centimes, null si la saisie n'est pas un montant */
export function parseEuros(input: string): number | null {
  const s = input.replace(/\s|€/g, '').replace(',', '.')
  if (!/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(s)) return null
  return Math.round(parseFloat(s) * 100)
}

/** Centimes → valeur d'un champ de saisie ("12,50", "200") */
export const toInput = (cents: number | null | undefined) =>
  cents ? (cents / 100).toFixed(2).replace('.', ',').replace(/,00$/, '') : ''

/** Ne garde que des chiffres et une seule virgule suivie de 2 décimales max */
export function cleanAmount(value: string) {
  const [int, ...rest] = value.replace(/\./g, ',').replace(/[^\d,]/g, '').split(',')
  return rest.length ? `${int},${rest.join('').slice(0, 2)}` : int
}

const MONTHS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
]

const SHORT_MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']

/** "Janvier 2027" → "janv." ; un nom de mois inventé reste tel quel */
export function shortLabel(label: string) {
  const i = MONTHS.indexOf(label.trim().split(/\s+/)[0].toLocaleLowerCase('fr'))
  return i < 0 ? label : SHORT_MONTHS[i]
}

const pad = (n: number) => String(n).padStart(2, '0')
export const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const todayISO = () => toISO(new Date())
export function fromISO(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** Minuscules et sans accents, pour que "epargne" trouve "Épargne" */
export const fold = (s: string) => s.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '')

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Nom du mois de budget : payée le 25 décembre → "Janvier 2027" */
export function defaultLabel(startISO: string) {
  const d = fromISO(startISO)
  const ref = d.getDate() >= 15 ? new Date(d.getFullYear(), d.getMonth() + 1, 1) : d
  return `${capitalize(MONTHS[ref.getMonth()])} ${ref.getFullYear()}`
}

/** "25 décembre" */
export const dayMonth = (iso: string) => fromISO(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })

/** "Mercredi 25 décembre" */
export const dayLong = (iso: string) =>
  capitalize(fromISO(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }))

/** "juillet 2027" */
export const monthYear = (iso: string) => fromISO(iso).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })

/** Nombre de mois restants avant une date (au moins 1) */
export function monthsUntil(iso: string) {
  const now = new Date()
  const d = fromISO(iso)
  return Math.max(1, (d.getFullYear() - now.getFullYear()) * 12 + d.getMonth() - now.getMonth())
}

/** Décale une date ISO de n jours */
export function addDays(iso: string, n: number) {
  const d = fromISO(iso)
  d.setDate(d.getDate() + n)
  return toISO(d)
}

/** Nombre de jours de a à b */
export const daysBetween = (a: string, b: string) => Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86_400_000)

/** Le lundi de la semaine d'une date */
export const weekStart = (iso: string) => addDays(iso, -((fromISO(iso).getDay() + 6) % 7))

/** "Aujourd’hui", "Hier", "Lundi 21 décembre" (avec l'année si ce n'est pas l'année en cours) */
export function dayTitle(iso: string) {
  const today = todayISO()
  if (iso === today) return 'Aujourd’hui'
  if (iso === addDays(today, -1)) return 'Hier'
  const d = fromISO(iso)
  const year = d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric'
  return capitalize(d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year }))
}

/** "Décembre 2026" */
export const monthTitle = (iso: string) => capitalize(monthYear(iso))
