import { useEffect, useState, type ReactNode } from 'react'
import {
  Bell, ChevronRight, DatabaseBackup, FileSpreadsheet, HandCoins, KeyRound, ListChecks, LockKeyhole, LogOut, Repeat, RotateCcw, ScanFace, ShieldCheck, Tags, UserRound, Zap,
} from 'lucide-react'
import { MoneyInput, Toggle } from '../components/ui'
import { saveSettings, useData } from '../lib/store'
import { isDemo, resetDemo } from '../lib/supabase'
import { signOutDevice, useSession } from '../lib/session'
import { attempt, openSheet, toast } from '../lib/ui'
import { activeCategories, pendingRefunds } from '../lib/selectors'
import { dayMonth, euros, parseEuros, toInput, todayISO } from '../lib/format'
import { backupJson, expensesCsv, shareFile } from '../lib/export'
import { disableFaceId, enableFaceId, faceIdAvailable, faceIdEnabled } from '../lib/lock'
import { getPrefs, setPrefs } from '../lib/prefs'
import { RELOCK_CHOICES, relockAfter } from '../lib/relock'

export function More() {
  const s = useData()
  const account = useSession(st => st.account)
  const [threshold, setThreshold] = useState(toInput(s.settings?.low_threshold))
  const [faceId, setFaceId] = useState(account ? faceIdEnabled(account.id) : false)
  const [canFaceId, setCanFaceId] = useState(false)
  const [lastBackup, setLastBackup] = useState(getPrefs().lastBackup)
  const [relock, setRelock] = useState(relockAfter)

  useEffect(() => {
    void faceIdAvailable().then(setCanFaceId)
  }, [])

  const pending = pendingRefunds(s)
  const todo = s.todos.filter(t => !t.done).length

  async function saveThreshold() {
    const cents = parseEuros(threshold) ?? 0
    if (cents === s.settings?.low_threshold) return
    if (await attempt(() => saveSettings({ low_threshold: cents }))) toast(`Alerte sous ${euros(cents)}`)
  }

  async function toggleFaceId(on: boolean) {
    if (!account) return
    if (!on) {
      disableFaceId(account.id)
      setFaceId(false)
      toast('Face ID désactivé sur cet appareil')
      return
    }
    try {
      await enableFaceId(account)
      setFaceId(true)
      toast('Secret s’ouvrira avec Face ID')
    } catch {
      toast('Face ID n’a pas pu être activé', { kind: 'error' })
    }
  }

  function changeRelock(minutes: number) {
    setPrefs({ relockAfter: minutes })
    setRelock(minutes)
  }

  async function exportCsv() {
    await shareFile(`secret-depenses-${todayISO()}.csv`, expensesCsv(s), 'text/csv')
  }

  async function exportBackup() {
    await shareFile(`secret-sauvegarde-${todayISO()}.json`, backupJson(s), 'application/json')
    const today = todayISO()
    setPrefs({ lastBackup: today })
    setLastBackup(today)
  }

  return (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">Réglages</p>
          <h1 className="page-title">Plus</h1>
        </div>
      </header>

      <section className="group">
        <h2 className="group-title">Compte</h2>
        <div className="row-field">
          <span className="row-field-label">
            <span className="nav-icon"><UserRound size={18} /></span> Connecté·e
          </span>
          <strong>{account?.name}</strong>
        </div>
        <NavRow icon={<KeyRound size={18} />} label="Changer mon code" onClick={() => openSheet({ type: 'changePin' })} />
        <NavRow icon={<ShieldCheck size={18} />} label="Code de secours" onClick={() => openSheet({ type: 'recoveryCode' })} />
      </section>

      <section className="group">
        <h2 className="group-title">Mon budget</h2>
        <NavRow icon={<Tags size={18} />} label="Catégories de base" value={String(activeCategories(s).length)} onClick={() => openSheet({ type: 'categories' })} />
        <NavRow icon={<Repeat size={18} />} label="Dépenses récurrentes" value={String(s.recurring.filter(r => r.active).length)} onClick={() => openSheet({ type: 'recurringList' })} />
        <NavRow icon={<Zap size={18} />} label="Raccourcis" value={String(s.shortcuts.length)} onClick={() => openSheet({ type: 'shortcutList' })} />
        <NavRow icon={<HandCoins size={18} />} label="Remboursements" value={pending.length ? `${pending.length} en attente` : ''} onClick={() => openSheet({ type: 'refunds' })} />
        <NavRow icon={<ListChecks size={18} />} label="À faire" value={todo ? String(todo) : ''} onClick={() => openSheet({ type: 'todos' })} />
      </section>

      <section className="group">
        <h2 className="group-title">Alertes</h2>
        <div className="row-field">
          <span className="row-field-label">
            <span className="nav-icon"><Bell size={18} /></span> Me prévenir sous
          </span>
          <span onBlur={() => void saveThreshold()}>
            <MoneyInput value={threshold} onChange={setThreshold} label="Seuil d’alerte" />
          </span>
        </div>
        <p className="group-hint">Une alerte s’affiche à l’accueil quand il te reste moins que ce montant, et dès qu’une catégorie est dépassée.</p>
      </section>

      <section className="group">
        <h2 className="group-title">Sécurité</h2>
        {canFaceId || faceId ? (
          <div className="row-field">
            <span className="row-field-label">
              <span className="nav-icon"><ScanFace size={18} /></span> Face ID sur cet appareil
            </span>
            <Toggle checked={faceId} onChange={v => void toggleFaceId(v)} label="Face ID sur cet appareil" />
          </div>
        ) : null}
        <div className="row-field">
          <label className="row-field-label" htmlFor="relock">
            <span className="nav-icon"><LockKeyhole size={18} /></span> Verrouiller
          </label>
          <select id="relock" className="select" value={relock} onChange={e => changeRelock(Number(e.target.value))}>
            {RELOCK_CHOICES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
        <p className="group-hint">
          {relock < 0
            ? `Secret s’ouvre directement, sans ${faceId ? 'Face ID ni code' : 'code'}. Toute personne qui a ton téléphone déverrouillé peut voir ton budget.`
            : `${relock === 0 ? 'À chaque ouverture' : 'Si tu n’as pas utilisé Secret pendant ce temps'}, ${faceId ? 'Face ID se lance tout seul. S’il ne te reconnaît pas, tu tapes ton code' : 'l’appli demande ton code'}.${relock === 0 ? '' : ' Avant, elle s’ouvre directement.'}`}
          {!canFaceId && !faceId && ' Face ID sera proposé quand l’appli sera ouverte depuis l’écran d’accueil de ton iPhone.'}
        </p>
      </section>

      <section className="group">
        <h2 className="group-title">Sauvegarde</h2>
        <NavRow icon={<FileSpreadsheet size={18} />} label="Exporter mes dépenses (Excel)" onClick={() => void exportCsv()} />
        <NavRow icon={<DatabaseBackup size={18} />} label="Sauvegarde complète" onClick={() => void exportBackup()} />
        <p className="group-hint">
          Tes données sont dans ta base Supabase. Une sauvegarde de temps en temps dans Fichiers ne fait pas de mal.
          {' '}Dernière sauvegarde : {lastBackup ? `le ${dayMonth(lastBackup)}` : 'jamais'}.
        </p>
      </section>

      <section className="group">
        <button type="button" className="nav-row danger" onClick={() => void signOutDevice()}>
          <span className="nav-icon"><LogOut size={18} /></span>
          <span className="nav-label">Me déconnecter de cet appareil</span>
        </button>
        {isDemo && (
          <button type="button" className="nav-row danger" onClick={resetDemo}>
            <span className="nav-icon"><RotateCcw size={18} /></span>
            <span className="nav-label">Effacer la démo et recommencer</span>
          </button>
        )}
      </section>

      <p className="footer-note">Secret · v1.7</p>
    </>
  )
}

function NavRow({ icon, label, value, onClick }: { icon: ReactNode; label: string; value?: string; onClick: () => void }) {
  return (
    <button type="button" className="nav-row" onClick={onClick}>
      <span className="nav-icon">{icon}</span>
      <span className="nav-label">{label}</span>
      {value ? <span className="nav-value">{value}</span> : null}
      <ChevronRight size={16} className="muted" />
    </button>
  )
}
