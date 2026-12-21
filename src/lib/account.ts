export interface Account {
  id: string
  name: string
  pin_length: number
}

/** Erreur à montrer telle quelle (code incorrect, nom déjà pris…) */
export class AuthError extends Error {
  constructor(message: string, readonly signedOut = false) {
    super(message)
  }
}

/** Connexion par nom et code, sans email */
export interface AuthApi {
  /** Le compte relié à cet appareil, ou null */
  restore(): Promise<Account | null>
  createAccount(name: string, pin: string): Promise<{ account: Account; recoveryCode: string }>
  login(name: string, pin: string): Promise<Account>
  /** Rejette une AuthError si le code est faux */
  verifyPin(pin: string): Promise<void>
  /** Renvoie la longueur du nouveau code */
  setPin(pin: string): Promise<number>
  resetPin(name: string, recoveryCode: string, newPin: string): Promise<{ account: Account; recoveryCode: string }>
  newRecoveryCode(): Promise<string>
  /** Détache cet appareil du compte */
  logout(): Promise<void>
}
