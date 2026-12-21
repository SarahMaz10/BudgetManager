export interface SuggestedCategory {
  name: string
  emoji: string
  on: boolean
  savings?: boolean
}

// Les catégories cochées sont celles choisies dans le questionnaire
export const SUGGESTED: SuggestedCategory[] = [
  { name: 'Logement', emoji: '🏠', on: true },
  { name: 'Charges', emoji: '💡', on: true },
  { name: 'Assurances', emoji: '🛡️', on: true },
  { name: 'Courses', emoji: '🛒', on: true },
  { name: 'Carburant', emoji: '⛽', on: true },
  { name: 'Transports', emoji: '🚇', on: true },
  { name: 'SNCF', emoji: '🚄', on: true },
  { name: 'Abonnements', emoji: '📺', on: true },
  { name: 'Shopping', emoji: '🛍️', on: true },
  { name: 'Sorties et loisirs', emoji: '🎉', on: true },
  { name: 'Animaux', emoji: '🐾', on: true },
  { name: 'Imprévus', emoji: '🆘', on: true },
  { name: 'Épargne', emoji: '🏦', on: true, savings: true },
  { name: 'Voiture', emoji: '🚗', on: false },
  { name: 'Restaurants', emoji: '🍽️', on: false },
  { name: 'Cafés et snacks', emoji: '☕', on: false },
  { name: 'Vêtements', emoji: '👗', on: false },
  { name: 'Beauté et soins', emoji: '💄', on: false },
  { name: 'Santé', emoji: '💊', on: false },
  { name: 'Téléphone et internet', emoji: '📱', on: false },
  { name: 'Voyages', emoji: '✈️', on: false },
  { name: 'Cadeaux', emoji: '🎁', on: false },
  { name: 'Sport', emoji: '🏋️', on: false },
  { name: 'Livres et formation', emoji: '📚', on: false },
  { name: 'Enfants', emoji: '👶', on: false },
  { name: 'Crédits', emoji: '💳', on: false },
]

// Sources de revenu proposées ; elle peut aussi en écrire une autre
export const INCOME_SOURCES = ['Salaire', 'Prime d’activité', 'APL (CAF)']

export const PAYMENT_METHODS =['Carte', 'Apple Pay', 'Espèces', 'Virement', 'Prélèvement']

export const EMOJIS = [
  '🏠', '💡', '🔥', '💧', '🛡️', '🛒', '🥖', '🍽️', '☕', '🍕', '🍔', '🍷',
  '⛽', '🚗', '🅿️', '🔧', '🚇', '🚄', '🚌', '🚕', '🚲', '✈️', '🌴', '🏖️',
  '🛍️', '👗', '👟', '👜', '💄', '💅', '💇‍♀️', '🧴', '💊', '🩺', '🏥', '🦷',
  '📱', '💻', '📺', '🎬', '🎵', '🎮', '📚', '🎓', '🎉', '🍸', '🎁', '🎂',
  '🐾', '🐶', '🐱', '👶', '🧸', '🏋️', '🧘‍♀️', '⚽', '🪴', '🛋️', '🧺', '🧹',
  '🏦', '🐷', '💰', '💶', '💳', '🧾', '🆘', '❤️', '⭐', '✨', '🎯', '💍',
]
