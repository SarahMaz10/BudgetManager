// Face ID : une clé d'accès (passkey) de l'iPhone, propre à chaque compte et à chaque appareil.
// C'est un verrou d'écran : sans Face ID, le code du compte (vérifié par la base) déverrouille.
const key = (accountId: string) => `secret-faceid-${accountId}`

const toB64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf)))
const fromB64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0))
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n))

export function faceIdEnabled(accountId: string) {
  try {
    return Boolean(localStorage.getItem(key(accountId)))
  } catch {
    return false
  }
}

export async function faceIdAvailable() {
  // La version de test, ouverte dans claude.ai, n'a pas accès à Face ID
  if (import.meta.env.VITE_DEMO === '1') return false
  try {
    return Boolean(window.PublicKeyCredential) && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
  } catch {
    return false
  }
}

/** À appeler depuis un tap : iOS demande Face ID pour créer la clé */
export async function enableFaceId(account: { id: string; name: string }) {
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: random(32),
      rp: { name: 'Secret' },
      user: { id: random(16), name: account.name, displayName: account.name },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null
  if (!cred) throw new Error('Face ID n’a pas été activé')
  localStorage.setItem(key(account.id), toB64(cred.rawId))
}

export function disableFaceId(accountId: string) {
  try {
    localStorage.removeItem(key(accountId))
  } catch {
    // rien à faire
  }
}

export async function faceIdUnlock(accountId: string): Promise<boolean> {
  try {
    const id = localStorage.getItem(key(accountId))
    if (!id) return false
    await navigator.credentials.get({
      publicKey: {
        challenge: random(32),
        allowCredentials: [{ type: 'public-key', id: fromB64(id) }],
        userVerification: 'required',
        timeout: 60_000,
      },
    })
    return true
  } catch {
    return false
  }
}
