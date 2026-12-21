import { useCallback, useEffect, useState } from 'react'
import { isConfigured, isDemo } from './lib/supabase'
import { loadAll, resetData, useData } from './lib/store'
import { lockApp, restoreSession, useSession } from './lib/session'
import { useUi } from './lib/ui'
import { LoadError, LockScreen, SetupMissing, SignedOut, Splash } from './screens/Auth'
import { Onboarding } from './screens/Onboarding'
import { Home } from './screens/Home'
import { Expenses } from './screens/Expenses'
import { Savings } from './screens/Savings'
import { More } from './screens/More'
import { TabBar, ToastHost } from './components/Chrome'
import { SheetRouter } from './sheets/SheetRouter'

/** Après une minute en arrière-plan, l'appli redemande Face ID ou le code */
const RELOCK_AFTER_MS = 60_000

export default function App() {
  const account = useSession(s => s.account)
  const locked = useSession(s => s.locked)
  const sessionError = useSession(s => s.error)
  const [loadError, setLoadError] = useState<string | null>(null)
  const ready = useData(s => s.ready)
  const hasSettings = useData(s => Boolean(s.settings))
  const accountId = account?.id

  useEffect(() => {
    if (isConfigured || isDemo) void restoreSession()
  }, [])

  // Les données se chargent pendant l'écran de verrouillage : l'appli est prête dès le déverrouillage
  const load = useCallback(() => {
    if (!accountId) return
    setLoadError(null)
    loadAll(accountId).catch((e: unknown) => setLoadError((e as Error)?.message ?? String(e)))
  }, [accountId])

  useEffect(() => {
    if (accountId) load()
    else resetData()
  }, [accountId, load])

  useEffect(() => {
    let hiddenAt = 0
    const onVisibility = () => {
      if (document.hidden) hiddenAt = Date.now()
      else if (hiddenAt && Date.now() - hiddenAt > RELOCK_AFTER_MS) lockApp()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  if (!isConfigured && !isDemo) return <SetupMissing />
  if (sessionError) return <LoadError message={sessionError} onRetry={() => void restoreSession()} />
  if (account === undefined) return <Splash />
  if (!account) return <SignedOut />
  if (locked) return <LockScreen account={account} />
  if (loadError) return <LoadError message={loadError} onRetry={load} />
  if (!ready) return <Splash />
  if (!hasSettings) return <><Onboarding /><Sheets /></>
  return <Main />
}

function Main() {
  const tab = useUi(s => s.tab)
  return (
    <>
      <main className="app">
        {isDemo && <p className="demo-banner">Version de test · tes données restent sur cet appareil</p>}
        {tab === 'home' ? <Home /> : tab === 'expenses' ? <Expenses /> : tab === 'savings' ? <Savings /> : <More />}
      </main>
      <TabBar />
      <Sheets />
    </>
  )
}

function Sheets() {
  const stack = useUi(s => s.stack)
  const top = stack[stack.length - 1]
  return (
    <>
      {top && <SheetRouter key={`${stack.length}-${top.type}`} sheet={top} />}
      <ToastHost />
    </>
  )
}
