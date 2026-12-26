import { useCallback, useEffect, useState } from 'react'
import { isConfigured, isDemo } from './lib/supabase'
import { loadAll, resetData, useData } from './lib/store'
import { leaveApp, restoreSession, resumeApp, useSession } from './lib/session'
import { useUi } from './lib/ui'
import { LoadError, LockScreen, SetupMissing, SignedOut, Splash } from './screens/Auth'
import { Onboarding } from './screens/Onboarding'
import { Home } from './screens/Home'
import { Expenses } from './screens/Expenses'
import { Charts } from './screens/Charts'
import { More } from './screens/More'
import { TabBar, ToastHost } from './components/Chrome'
import { SheetRouter } from './sheets/SheetRouter'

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
    // Seul le premier départ compte, jusqu'au retour : une page rechargée en arrière-plan ne prolonge pas le délai
    let away = document.hidden
    const onLeave = () => {
      if (!away) leaveApp()
      away = true
    }
    const onVisibility = () => {
      if (document.hidden) return onLeave()
      away = false
      resumeApp()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onLeave)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onLeave)
    }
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
        {tab === 'home' ? <Home /> : tab === 'expenses' ? <Expenses /> : tab === 'charts' ? <Charts /> : <More />}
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
