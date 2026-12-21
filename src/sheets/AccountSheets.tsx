import { useState } from 'react'
import { Sheet } from '../components/Sheet'
import { PinPad } from '../components/PinPad'
import { RecoveryCode } from '../components/RecoveryCode'
import { auth, authMessage } from '../lib/auth'
import { AuthError } from '../lib/account'
import { signedOutHere, updateAccount } from '../lib/session'
import { closeSheet, toast } from '../lib/ui'

/** Nouveau code, sans demander l'ancien : l'appli est déjà déverrouillée (Face ID ou code) */
export function ChangePinSheet() {
  const [step, setStep] = useState<'pin' | 'confirm'>('pin')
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
      const length = await auth.setPin(pin)
      updateAccount({ pin_length: length })
      toast('Ton code a été changé')
      closeSheet()
    } catch (e) {
      if (e instanceof AuthError && e.signedOut) return signedOutHere()
      setError(authMessage(e))
      setConfirm('')
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={step === 'pin' ? 'Nouveau code' : 'Confirme ton code'}
      onClose={closeSheet}
      footer={
        step === 'pin' ? (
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
        ) : (
          <button type="button" className="btn btn-ghost" onClick={() => setStep('pin')}>Retour</button>
        )
      }
    >
      <p className="hint center">{step === 'pin' ? '4 à 6 chiffres.' : 'Tape-le une deuxième fois.'}</p>
      {step === 'pin' ? (
        <PinPad value={pin} onChange={setPin} />
      ) : (
        <PinPad value={confirm} onChange={v => void onConfirm(v)} maxLength={pin.length} dots={pin.length} disabled={busy} shake={shake} />
      )}
      {error && <p className="form-error">{error}</p>}
    </Sheet>
  )
}

export function RecoveryCodeSheet() {
  const [code, setCode] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function generate() {
    setBusy(true)
    setError('')
    try {
      setCode(await auth.newRecoveryCode())
    } catch (e) {
      if (e instanceof AuthError && e.signedOut) return signedOutHere()
      setError(authMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet title="Code de secours" onClose={closeSheet}>
      <p className="muted">
        Il sert à choisir un nouveau code si tu oublies le tien, depuis n’importe quel appareil. Tu en as reçu un à la création de ton compte.
      </p>
      {code ? (
        <>
          <RecoveryCode code={code} />
          <p className="hint">Fais une capture d’écran ou garde-le dans Notes. L’ancien code de secours ne marche plus.</p>
        </>
      ) : (
        <>
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void generate()}>
            Générer un nouveau code de secours
          </button>
          <p className="hint">Utile si tu as perdu l’ancien. Il ne marchera plus une fois le nouveau créé.</p>
        </>
      )}
      {error && <p className="form-error">{error}</p>}
    </Sheet>
  )
}
