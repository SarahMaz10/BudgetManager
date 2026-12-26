// Mode démo (`npm run dev` sans clés Supabase, ou version de test `npm run demo`) :
// imite la base Supabase et la connexion par nom et code, dans le navigateur.
// Les codes y sont gardés en clair : c'est uniquement pour tester.
import type { Backend, Raw } from './backend'
import { AuthError, type Account, type AuthApi } from './account'
import type { Table } from './types'
import { todayISO } from './format'

export const DEMO_KEY = 'secret-demo-db'

interface DemoAccount {
  id: string
  name: string
  pin: string
  recovery: string
  failed: number
  locked_until: number | null
}

interface DemoDb {
  version?: number
  /** Réglages, par compte */
  settings: Record<string, Raw>
  tables: Partial<Record<Table, Raw[]>>
  accounts: DemoAccount[]
  /** Le compte connecté sur cet appareil */
  device: string | null
}

const VERSION = 3
/** Propriétaire des données créées avant l'arrivée des comptes */
const LEGACY = 'demo'

const empty = (): DemoDb => ({ version: VERSION, settings: {}, tables: {}, accounts: [], device: null })

// Copie en mémoire : la démo marche aussi quand le navigateur refuse le stockage (navigation privée)
let memory: DemoDb = empty()

function read(): DemoDb {
  try {
    const raw = localStorage.getItem(DEMO_KEY)
    if (raw) {
      const db = JSON.parse(raw) as DemoDb
      const migrated = (db.version ?? 1) < VERSION
      memory = migrate(db)
      if (migrated) write(memory)
    }
  } catch {
    // stockage indisponible ou illisible : on garde la copie en mémoire
  }
  return memory
}

function write(db: DemoDb) {
  memory = db
  try {
    localStorage.setItem(DEMO_KEY, JSON.stringify(db))
  } catch {
    // stockage indisponible : les données restent le temps de la visite
  }
}

function migrate(db: DemoDb): DemoDb {
  let version = db.version ?? 1
  // v2 : la paie unique de chaque mois devient une source de revenu "Salaire" (comme dans schema.sql)
  if (version < 2) {
    const incomes = rows(db, 'incomes')
    for (const p of rows(db, 'periods')) {
      const amount = Number(p.income ?? 0)
      if (amount > 0 && !incomes.some(i => i.period_id === p.id)) {
        incomes.push({ id: uuid(), user_id: LEGACY, created_at: p.created_at, period_id: p.id, label: 'Salaire', amount, received_on: p.start_date })
      }
      p.income = 0
    }
    version = 2
  }
  // v3 : comptes par nom et code ; les données d'avant iront au premier compte créé
  if (version < 3) {
    const legacy = db.settings as unknown as Raw | null
    db.settings = legacy ? { [LEGACY]: { ...legacy, user_id: LEGACY } } : {}
    db.accounts = []
    db.device = null
    version = 3
  }
  db.version = version
  return db
}

const rows = (db: DemoDb, table: Table) => (db.tables[table] ??= [])
const round2 = (n: number) => Math.round(n * 100) / 100

// crypto.randomUUID n'existe pas en http (test depuis le téléphone sur le réseau local)
function randomHex(bytes: number) {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map(x => x.toString(16).padStart(2, '0')).join('')
}

function uuid() {
  const h = randomHex(16).split('')
  h[12] = '4'
  h[16] = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16)
  const s = h.join('')
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`
}

// Valeurs par défaut des colonnes, comme dans supabase/schema.sql
function defaults(table: Table): Raw {
  switch (table) {
    case 'categories': return { emoji: '💸', is_savings: false, position: 0, archived: false }
    case 'periods': return { closed_at: null }
    case 'incomes': return { received_on: todayISO() }
    case 'budgets': return { category_id: null, emoji: '💸', amount: 0, position: 0, note: null }
    case 'expenses':
      return { spent_on: todayISO(), note: null, payment_method: null, goal_id: null, recurring_id: null, refund_amount: null, refund_from: null, refunded_on: null }
    case 'goals': return { emoji: '🎯', target: null, deadline: null, archived: false, position: 0 }
    case 'goal_moves': return { period_id: null, moved_on: todayISO(), note: null }
    case 'recurring': return { payment_method: null, active: true }
    case 'shortcuts': return { emoji: '⚡', payment_method: null, position: 0 }
    case 'transfers': return {}
    case 'todos': return { done: false, position: 0, budget_id: null, expense_id: null }
  }
}

// Les "on delete cascade / set null" du schéma
function cascade(db: DemoDb, table: Table, id: string) {
  const keep = (t: Table, fn: (r: Raw) => boolean) => { db.tables[t] = rows(db, t).filter(fn) }
  const nullify = (t: Table, field: string) => { for (const r of rows(db, t)) if (r[field] === id) r[field] = null }
  keep(table, r => r.id !== id)
  switch (table) {
    case 'periods':
      keep('incomes', r => r.period_id !== id)
      keep('budgets', r => r.period_id !== id)
      keep('expenses', r => r.period_id !== id)
      keep('transfers', r => r.period_id !== id)
      nullify('goal_moves', 'period_id')
      break
    case 'budgets':
      keep('expenses', r => r.budget_id !== id)
      keep('todos', r => r.budget_id !== id)
      keep('transfers', r => r.from_budget !== id && r.to_budget !== id)
      break
    case 'expenses':
      nullify('todos', 'expense_id')
      break
    case 'categories':
      nullify('budgets', 'category_id')
      keep('recurring', r => r.category_id !== id)
      keep('shortcuts', r => r.category_id !== id)
      break
    case 'goals':
      keep('goal_moves', r => r.goal_id !== id)
      nullify('expenses', 'goal_id')
      break
    case 'recurring':
      nullify('expenses', 'recurring_id')
      break
    default:
      break
  }
}

function owner(db: DemoDb) {
  if (!db.device) throw new AuthError('Cet appareil n’est plus connecté.', true)
  return db.device
}

export const demoBackend: Backend = {
  async list(table) {
    const db = read()
    return rows(db, table).filter(r => r.user_id === db.device)
  },
  async insert(table, input) {
    const db = read()
    const me = owner(db)
    const now = new Date().toISOString()
    const created = input.map(r => ({ id: uuid(), created_at: now, ...defaults(table), ...r, user_id: me }))
    rows(db, table).push(...created)
    write(db)
    return created
  },
  async update(table, id, patch) {
    const db = read()
    const me = owner(db)
    const list = rows(db, table)
    const i = list.findIndex(r => r.id === id && r.user_id === me)
    if (i < 0) throw new Error('Élément introuvable')
    list[i] = { ...list[i], ...patch }
    write(db)
    return list[i]
  },
  async remove(table, id) {
    const db = read()
    const me = owner(db)
    if (rows(db, table).some(r => r.id === id && r.user_id === me)) cascade(db, table, id)
    write(db)
  },
  async getSettings() {
    const db = read()
    return db.device ? (db.settings[db.device] ?? null) : null
  },
  async saveSettings(row) {
    const db = read()
    const me = owner(db)
    db.settings[me] = { display_name: '', low_threshold: 100, created_at: new Date().toISOString(), ...db.settings[me], ...row, user_id: me }
    write(db)
    return db.settings[me]
  },
  async moveBudget(fromId, toId, amount) {
    const db = read()
    const me = owner(db)
    const budgets = rows(db, 'budgets').filter(b => b.user_id === me)
    const from = budgets.find(b => b.id === fromId)
    const to = budgets.find(b => b.id === toId)
    if (!from || !to || fromId === toId || from.period_id !== to.period_id) throw new Error('Catégories introuvables')
    if ((from.amount as number) < amount) throw new Error('Montant trop élevé')
    from.amount = round2((from.amount as number) - amount)
    to.amount = round2((to.amount as number) + amount)
    rows(db, 'transfers').push({
      id: uuid(), user_id: me, created_at: new Date().toISOString(),
      period_id: from.period_id, from_budget: fromId, to_budget: toId, amount,
    })
    write(db)
  },
}

/* ---------- Connexion par nom et code ---------- */

const MAX_TRIES = 5
const LOCK_MS = 15 * 60_000

const pinOk = (pin: string) => /^\d{4,6}$/.test(pin)
const normalizeCode = (code: string) => code.toUpperCase().replace(/[^0-9A-F]/g, '')
const formatCode = (c: string) => `${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8, 12)}`
const pub = (a: DemoAccount): Account => ({ id: a.id, name: a.name, pin_length: a.pin.length })
const byName = (db: DemoDb, name: string) => db.accounts.find(a => a.name.toLowerCase() === name.trim().toLowerCase())

function checkLock(a: DemoAccount) {
  if (a.locked_until && a.locked_until > Date.now()) {
    throw new AuthError(`Trop d’essais. Réessaie dans ${Math.ceil((a.locked_until - Date.now()) / 60_000)} min.`)
  }
}

function fail(db: DemoDb, a: DemoAccount, message: string): never {
  a.failed += 1
  a.locked_until = a.failed >= MAX_TRIES ? Date.now() + LOCK_MS : null
  write(db)
  checkLock(a)
  throw new AuthError(message)
}

function succeed(db: DemoDb, a: DemoAccount) {
  a.failed = 0
  a.locked_until = null
  db.device = a.id
  write(db)
}

/** Le premier compte créé récupère les données de test saisies avant l'arrivée des comptes */
function adoptLegacy(db: DemoDb, accountId: string) {
  for (const list of Object.values(db.tables)) for (const r of list ?? []) if (r.user_id === LEGACY) r.user_id = accountId
  if (db.settings[LEGACY]) {
    db.settings[accountId] = { ...db.settings[LEGACY], user_id: accountId }
    delete db.settings[LEGACY]
  }
}

/** Des données de test existent déjà sans compte : elles iront au compte créé */
export function demoHasLegacyData() {
  const db = read()
  return db.accounts.length === 0 && Object.values(db.tables).some(list => list?.some(r => r.user_id === LEGACY))
}

export const demoAuth: AuthApi = {
  async restore() {
    const db = read()
    const a = db.accounts.find(x => x.id === db.device)
    return a ? pub(a) : null
  },
  async createAccount(name, pin) {
    const db = read()
    const n = name.trim()
    if (!n || n.length > 30) throw new AuthError('Choisis un nom de 30 caractères maximum.')
    if (!pinOk(pin)) throw new AuthError('Le code doit faire 4 à 6 chiffres.')
    if (byName(db, n)) throw new AuthError('Ce nom est déjà pris.')
    const recovery = randomHex(6).toUpperCase()
    const a: DemoAccount = { id: uuid(), name: n, pin, recovery, failed: 0, locked_until: null }
    if (db.accounts.length === 0) adoptLegacy(db, a.id)
    db.accounts.push(a)
    succeed(db, a)
    return { account: pub(a), recoveryCode: formatCode(recovery) }
  },
  async login(name, pin) {
    const db = read()
    const a = byName(db, name)
    if (!a) throw new AuthError('Aucun compte à ce nom.')
    checkLock(a)
    if (a.pin !== pin) fail(db, a, 'Code incorrect.')
    succeed(db, a)
    return pub(a)
  },
  async verifyPin(pin) {
    const db = read()
    const a = db.accounts.find(x => x.id === db.device)
    if (!a) throw new AuthError('Cet appareil n’est plus connecté.', true)
    checkLock(a)
    if (a.pin !== pin) fail(db, a, 'Code incorrect.')
    succeed(db, a)
  },
  async setPin(pin) {
    const db = read()
    const a = db.accounts.find(x => x.id === db.device)
    if (!a) throw new AuthError('Cet appareil n’est plus connecté.', true)
    if (!pinOk(pin)) throw new AuthError('Le code doit faire 4 à 6 chiffres.')
    a.pin = pin
    succeed(db, a)
    return pin.length
  },
  async resetPin(name, recoveryCode, newPin) {
    const db = read()
    const a = byName(db, name)
    if (!a) throw new AuthError('Aucun compte à ce nom.')
    checkLock(a)
    if (normalizeCode(recoveryCode) !== a.recovery) fail(db, a, 'Code de secours incorrect.')
    if (!pinOk(newPin)) throw new AuthError('Le code doit faire 4 à 6 chiffres.')
    a.pin = newPin
    a.recovery = randomHex(6).toUpperCase()
    succeed(db, a)
    return { account: pub(a), recoveryCode: formatCode(a.recovery) }
  },
  async newRecoveryCode() {
    const db = read()
    const a = db.accounts.find(x => x.id === db.device)
    if (!a) throw new AuthError('Cet appareil n’est plus connecté.', true)
    a.recovery = randomHex(6).toUpperCase()
    write(db)
    return formatCode(a.recovery)
  },
  async logout() {
    const db = read()
    db.device = null
    write(db)
  },
}
