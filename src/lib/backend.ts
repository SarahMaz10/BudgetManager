import { isDemo, supabase } from './supabase'
import { demoBackend } from './demo'
import type { Table } from './types'

export type Raw = Record<string, unknown>

/** Accès aux données, montants en euros comme dans la base */
export interface Backend {
  list(table: Table): Promise<Raw[]>
  insert(table: Table, rows: Raw[]): Promise<Raw[]>
  update(table: Table, id: string, patch: Raw): Promise<Raw>
  remove(table: Table, id: string): Promise<void>
  getSettings(): Promise<Raw | null>
  saveSettings(row: Raw): Promise<Raw>
  moveBudget(fromId: string, toId: string, amount: number): Promise<void>
}

const supabaseBackend: Backend = {
  async list(table) {
    const out: Raw[] = []
    const size = 1000
    for (let from = 0; ; from += size) {
      const { data, error } = await supabase.from(table).select('*').order('created_at').range(from, from + size - 1)
      // Base pas encore mise à jour (schema.sql) : l'appli marche quand même, sans la liste
      if (table === 'todos' && (error?.code === 'PGRST205' || error?.code === '42P01')) return []
      if (error) throw error
      out.push(...(data as Raw[]))
      if (data.length < size) return out
    }
  },
  async insert(table, rows) {
    const { data, error } = await supabase.from(table).insert(rows).select()
    if (error) throw error
    return data as Raw[]
  },
  async update(table, id, patch) {
    const { data, error } = await supabase.from(table).update(patch).eq('id', id).select().single()
    if (error) throw error
    return data as Raw
  },
  async remove(table, id) {
    const { error } = await supabase.from(table).delete().eq('id', id)
    if (error) throw error
  },
  async getSettings() {
    const { data, error } = await supabase.from('settings').select('*').maybeSingle()
    if (error) throw error
    return data as Raw | null
  },
  async saveSettings(row) {
    const { data, error } = await supabase.from('settings').upsert(row).select().single()
    if (error) throw error
    return data as Raw
  },
  async moveBudget(fromId, toId, amount) {
    const { error } = await supabase.rpc('move_budget', { p_from: fromId, p_to: toId, p_amount: amount })
    if (error) throw error
  },
}

export const backend: Backend = isDemo ? demoBackend : supabaseBackend
