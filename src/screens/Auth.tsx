import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ScanFace } from 'lucide-react'
import { Logo } from '../components/Logo'
import { PinPad } from '../components/PinPad'
import { RecoveryCode } from '../components/RecoveryCode'
import { auth, authMessage } from '../lib/auth'
import { AuthError, type Account } from '../lib/account'
import { signedIn, signedOutHere, signOutDevice, unlockApp } from '../lib/session'
import { enableFaceId, faceIdAvailable, faceIdEnabled, faceIdUnlock } from '../lib/lock'
import { getPrefs } from '../lib/prefs'
import { isDemo } from '../lib/supabase'
import { demoHasLegacyData } from '../lib/demo'

function Shell({ title, subtitle, onBack, children }: { title: string; subtitle?: ReactNode; onBack?: () => void; children: ReactNode }) {
  return (
    <div className="auth">
      {onBack && (
        <button type="button" className="icon-btn auth-back" onClick={onBack} aria-label="Retour">
          <ArrowLeft size={18} />
        </button>
      )}
      <Logo size={64} />
      <h1 className="auth-title">{title}</h1>
      {subtitle && <p className="muted auth-sub">{subtitle}</p>}
      <div className="auth-form">{children}</div>
    </div>
  )
}

/* ---------- Pas encore connecté sur cet appareil ---------- */

type View =
  | { kind: 'welcome' }
  | { kind: 'login' }
  | { kind: 'create' }
  | { kind: 'reset'; name: string }
  | { kind: 'after'; account: Account; recoveryCode?: string }

export function SignedOut() {
  const lastName = getPrefs().lastName ?? ''
  const [view, setView] = useState<View>(lastName ? { kind: 'login' } : { kind: 'welcome' })
  const done = (account: Account, recoveryCode?: string) => setView({ kind: 'after', account, recoveryCode })
  const home = () => setView(lastName ? { kind: 'login' } : { kind: 'welcome' })

  switch (view.kind) {
    case 'welcome':
      return <Welcome onCreate={() => setView({ kind: 'create' })} onLogin={() => setView({ kind: 'login' })} />
    case 'login':
      return (
        <LoginFlow
          initialName={lastName}
          onDone={done}
          onCreate={() => setView({ kind: 'create' })}
          onForgot={name => setView({ kind: 'reset', name })}
        />
      )
    case 'create':
      return <CreateFlow onDone={done} onBack={home} />
    case 'reset':
      return <ResetFlow initialName={view.name} onDone={done} onBack={() => setView({ kind: 'login' })} />
    case 'after':
      return <AfterSignIn account={view.account} recoveryCode={view.recoveryCode} />
  }
}

function Welcome({ onCreate, onLogin }: { onCreate: () => void; onLogin: () => void }) {
  const legacy = isDemo && demoHasLegacyData()
  return (
    <div className="auth">
      <Logo size={96} />
      <h1 className="auth-title">Secret</h1>
      <p className="muted auth-sub">Ton budget, rien qu’à toi.</p>
      <div className="auth-form">
        <button type="button" className="btn btn-primary" onClick={onCreate}>Créer mon compte</button>
        <button type="button" className="btn btn-ghost" onClick={onLogin}>J’ai déjà un compte</button>
      </div>
      {isDemo && (
        <p className="hint center">
          Version de test : tout reste sur cet appareil.
          {legacy && ' Les dépenses que tu as déjà saisies seront reprises dans ton nouveau compte.'}
        </p>
      )}
    </div>
  )
}

function LoginFlow({ initialName, onDone, onCreate, onForgot }: {
  initialName: string
  onDone: (account: Account) => void
  onCreate: () => void
  onForgot: (name: string) => void
}) {
  const [name, setName] = useState(initialName)
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [shake, setShake] = useState(0)
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (!name.trim() || pin.length < 4) return
    setBusy(true)
    setError('')
    try {
      onDone(await auth.login(name, pin))
    } catch (e) {
      setError(authMessage(e))
      setShake(x => x + 1)
      setPin('')
      setBusy(false)
    }
  }

  return (
    <Shell title="Connexion">
      <input
        className="field auth-name"
        value={name}
        onChange={e => setName(e.target.value)}
        placeholder="Ton nom"
        aria-label="Nom"
        autoComplete="username"
        autoCapitalize="words"
      />
      <PinPad value={pin} onChange={v => { setPin(v); setError('') }} disabled={busy} shake={shake} />
      {error && <p className="form-error">{error}</p>}
      <button type="button" className="btn btn-primary" disabled={busy || !name.trim() || pin.length < 4} onClick={() => void submit()}>
        {busy ? 'Connexion…' : 'Me connecter'}
      </button>
      <div className="auth-links">
        <button type="button" className="link-btn" onClick={() => onForgot(name)}>Code oublié ?</button>
        <button type="button" className="link-btn" onClick={onCreate}>Créer un compte</button>
      </div>
    </Shell>
  )
}

function CreateFlow({ onDone, onBack }: { onDone: (account: Account, recoveryCode: string) => void; onBack: () => void }) {
  const [step, setStep] = useState<'name' | 'pin' | 'confirm'>('name')
  const [name, setName] = useState('')
  const [pin, setPin] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [shake, setShake] = useState(0)
  const [busy, setBusy] = useState(false)

  async function onConfirm(value: string) {
    setConfirm(value)
    setError('')
    if (value.length !== pin.length) return
    if (value !== pin) {
      setError('Les deux codes ne sont pas pareils. Recommence.')
      setShake(x => x + 1)
      setConfirm('')
      return
    }
    setBusy(true)
    try {
      const r = await auth.createAccount(name, pin)
      onDone(r.account, r.recoveryCode)
    } catch (e) {
      const message = authMessage(e)
      setError(message)
      setConfirm('')
      setBusy(false)
      if (/nom/i.test(message)) setStep('name')
    }
  }

  if (step === 'name') {
    return (
      <Shell title="Créer mon compte" subtitle="Ton prénom ou un surnom : il te sert à te connecter." onBack={onBack}>
        <input
          className="field auth-name"
          value={name}
          onChange={e => { setName(e.target.value); setError('') }}
          placeholder="Ton nom"
          aria-label="Nom"
          autoComplete="username"
          autoCapitalize="words"
          maxLength={30}
          autoFocus
          onKeyDown={e => e.key === 'Enter' && name.trim() && setStep('pin')}
        />
        {error && <p className="form-error">{error}</p>}
        <button type="button" className="btn btn-primary" disabled={!name.trim()} onClick={() => setStep('pin')}>Continuer</button>
      </Shell>
    )
  }

  if (step === 'pin') {
    return (
      <Shell title="Choisis ton code" subtitle="4 à 6 chiffres, que tu retiendras facilement." onBack={() => setStep('name')}>
        <PinPad value={pin} onChange={setPin} />
        <button
          type="button"
          className="btn btn-primary"
          disabled={pin.length < 4}
          onClick={() => {
            setConfirm('')
            setStep('confirm')
          }}
        >
          Continuer
        </button>
      </Shell>
    )
  }

  return (
    <Shell title="Confirme ton code" subtitle="Tape-le une deuxième fois." onBack={() => setStep('pin')}>
      <PinPad value={confirm} onChange={v => void onConfirm(v)} maxLength={pin.length} dots={pin.length} disabled={busy} shake={shake} />
      {error && <p className="form-error">{error}</p>}
    </Shell>
  )
}

function ResetFlow({ initialName, onDone, onBack }: {
  initialName: string
  onDone: (account: Account, recoveryCode: string) => void
  onBack: () => void
}) {
  const [step, setStep] = useState<'code' | 'pin' | 'confirm'>('code')
  const [name, setName] = useState(initialName)
  const [code, setCode] = useState('')
  const [pin, setPin] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [shake, setShake] = useState(0)
  const [busy, setBusy] = useState(false)
  const codeOk = code.replace(/[^0-9a-f]/gi, '').length === 12

  async function onConfirm(value: string) {
    setConfirm(value)
    setError('')
    if (value.length !== pin.length) return
    if (value !== pin) {
      setError('Les deux codes ne sont pas pareils. Recommence.')
      setShake(x => x + 1)
      setConfirm('')
      return
    }
    setBusy(true)
    try {
      const r = await auth.resetPin(name, code, pin)
      onDone(r.account, r.recoveryCode)
    } catch (e) {
      setError(authMessage(e))
      setConfirm('')
      setBusy(false)
      setStep('code')
    }
  }

  if (step === 'code') {
    return (
      <Shell title="Code oublié" subtitle="Avec ton code de secours, tu choisis un nouveau code." onBack={onBack}>
        <label className="field-label">
          Ton nom
          <input className="field" value={name} onChange={e => setName(e.target.value)} autoComplete="username" autoCapitalize="words" />
        </label>
        <label className="field-label">
          Code de secours
          <input
            className="field recovery-input"
            value={code}
            onChange={e => { setCode(e.target.value.toUpperCase()); setError('') }}
            placeholder="XXXX-XXXX-XXXX"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button type="button" className="btn btn-primary" disabled={!name.trim() || !codeOk} onClick={() => setStep('pin')}>
          Continuer
        </button>
        <p className="hint center">
          Plus de code de secours ? La personne qui a installé l’appli peut changer ton code depuis Supabase (voir le guide).
        </p>
      </Shell>
    )
  }

  if (step === 'pin') {
    return (
      <Shell title="Nouveau code" subtitle="4 à 6 chiffres." onBack={() => setStep('code')}>
        <PinPad value={pin} onChange={setPin} />
        <button
          type="button"
          className="btn btn-primary"
          disabled={pin.length < 4}
          onClick={() => {
            setConfirm('')
            setStep('confirm')
          }}
        >
          Continuer
        </button>
      </Shell>
    )
  }

  return (
    <Shell title="Confirme ton code" subtitle="Tape-le une deuxième fois." onBack={() => setStep('pin')}>
      <PinPad value={confirm} onChange={v => void onConfirm(v)} maxLength={pin.length} dots={pin.length} disabled={busy} shake={shake} />
      {error && <p className="form-error">{error}</p>}
    </Shell>
  )
}

/** Après la connexion : montrer le code de secours (nouveau compte), proposer Face ID, puis entrer */
function AfterSignIn({ account, recoveryCode }: { account: Account; recoveryCode?: string }) {
  const [step, setStep] = useState<'code' | 'faceid'>(recoveryCode ? 'code' : 'faceid')
  const [offerFaceId, setOfferFaceId] = useState<boolean | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    void faceIdAvailable().then(ok => setOfferFaceId(ok && !faceIdEnabled(account.id)))
  }, [account.id])

  useEffect(() => {
    if (step === 'faceid' && offerFaceId === false) signedIn(account)
  }, [step, offerFaceId, account])

  async function activate() {
    try {
      await enableFaceId(account)
      signedIn(account)
    } catch {
      setError('Face ID n’a pas pu être activé. Tu pourras réessayer dans Plus.')
    }
  }

  if (step === 'code' && recoveryCode) {
    return (
      <Shell title="Ton code de secours" subtitle="Si un jour tu oublies ton code, celui-ci te permettra d’en choisir un nouveau.">
        <RecoveryCode code={recoveryCode} />
        <p className="hint center">Fais une capture d’écran ou garde-le dans Notes. Il ne sera plus affiché.</p>
        <button type="button" className="btn btn-primary" onClick={() => setStep('faceid')}>C’est noté</button>
      </Shell>
    )
  }

  if (!offerFaceId) return <Splash />

  return (
    <Shell title="Face ID" subtitle="Ouvrir Secret avec ton visage, sans taper ton code ?">
      <span className="auth-icon"><ScanFace size={54} strokeWidth={1.5} /></span>
      {error && <p className="form-error">{error}</p>}
      <button type="button" className="btn btn-primary" onClick={() => void activate()}>Activer Face ID</button>
      <button type="button" className="btn btn-ghost" onClick={() => signedIn(account)}>{error ? 'Continuer' : 'Plus tard'}</button>
    </Shell>
  )
}

/* ---------- Écran de verrouillage, une fois passé le délai choisi ---------- */

export function LockScreen({ account }: { account: Account }) {
  const hasFaceId = faceIdEnabled(account.id)
  const [view, setView] = useState<'pin' | 'reset' | { account: Account; recoveryCode: string }>('pin')
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [shake, setShake] = useState(0)
  const [busy, setBusy] = useState(false)
  const [forgot, setForgot] = useState(false)
  const triedFaceId = useRef(false)

  async function tryFaceId() {
    setError('')
    if (await faceIdUnlock(account.id)) unlockApp()
  }

  // Face ID se lance tout seul à l'ouverture ; si iOS le refuse sans tap, le bouton reste là
  useEffect(() => {
    if (hasFaceId && !triedFaceId.current) {
      triedFaceId.current = true
      void tryFaceId()
    }
  }, [])

  async function onPin(value: string) {
    setPin(value)
    setError('')
    if (value.length !== account.pin_length) return
    setBusy(true)
    try {
      await auth.verifyPin(value)
      unlockApp()
    } catch (e) {
      if (e instanceof AuthError && e.signedOut) return signedOutHere()
      setError(authMessage(e))
      setShake(x => x + 1)
      setPin('')
      setBusy(false)
    }
  }

  if (view === 'reset') {
    return <ResetFlow initialName={account.name} onDone={(a, code) => setView({ account: a, recoveryCode: code })} onBack={() => setView('pin')} />
  }
  if (typeof view === 'object') return <AfterSignIn account={view.account} recoveryCode={view.recoveryCode} />

  return (
    <div className="auth lock">
      <Logo size={64} />
      <h1 className="auth-title">Bonjour {account.name}</h1>
      <p className="muted auth-sub">{hasFaceId ? 'Face ID ou ton code' : 'Entre ton code'}</p>
      <div className="auth-form">
        <PinPad
          value={pin}
          onChange={v => void onPin(v)}
          maxLength={account.pin_length}
          dots={account.pin_length}
          disabled={busy}
          shake={shake}
          leftKey={
            hasFaceId ? (
              <button type="button" className="pin-key pin-ghost" onClick={() => void tryFaceId()} aria-label="Déverrouiller avec Face ID">
                <ScanFace size={28} />
              </button>
            ) : null
          }
        />
        {error && <p className="form-error">{error}</p>}
        <div className="auth-links">
          <button type="button" className="link-btn" onClick={() => setForgot(f => !f)}>Code oublié ?</button>
          <button type="button" className="link-btn" onClick={() => void signOutDevice()}>Changer de compte</button>
        </div>
        {forgot && (
          <div className="card-inset stack">
            {hasFaceId && (
              <p className="hint">
                Déverrouille avec Face ID, puis va dans <strong>Plus › Changer mon code</strong> : pas besoin de l’ancien.
              </p>
            )}
            <p className="hint">Sinon, ton code de secours te permet d’en choisir un nouveau.</p>
            <button type="button" className="btn btn-secondary" onClick={() => setView('reset')}>J’ai mon code de secours</button>
          </div>
        )}
      </div>
    </div>
  )
}

/* ---------- Écrans d'attente et d'erreur ---------- */

export function Splash() {
  return (
    <div className="splash" aria-label="Chargement">
      <Logo size={88} />
    </div>
  )
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="auth">
      <Logo size={72} />
      <h1 className="auth-title">Impossible de charger tes données</h1>
      <p className="muted auth-sub">{/fetch|network|load failed/i.test(message) ? 'Vérifie ta connexion internet.' : message}</p>
      <div className="auth-form">
        <button type="button" className="btn btn-primary" onClick={onRetry}>Réessayer</button>
        <button type="button" className="btn btn-ghost" onClick={() => void signOutDevice()}>Me déconnecter</button>
      </div>
    </div>
  )
}

export function SetupMissing() {
  return (
    <div className="auth">
      <Logo size={72} />
      <h1 className="auth-title">Il manque la configuration</h1>
      <p className="muted auth-sub">
        Ajoute les variables <code>VITE_SUPABASE_URL</code> et <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> dans Vercel
        (Settings › Environment Variables), puis redéploie. En local, mets-les dans <code>.env.local</code>.
      </p>
    </div>
  )
}
