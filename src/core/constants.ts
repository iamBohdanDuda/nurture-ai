export const APP_NAME = 'NurtureAI';

// Freemium limits
export const FREE_MESSAGE_LIMIT = 10; // per week
export const FREE_PHOTO_LIMIT = 5;    // per week, enforced by the meal-scanner edge function

export const DEFAULT_VITAMINS = [
  { id: 'prenatal', name: 'Prenatal Multivitamin' },
  { id: 'folic_acid', name: 'Folic Acid' },
  { id: 'iron', name: 'Iron Supplement' },
  { id: 'dha', name: 'DHA / Omega-3' },
] as const;

// Pregnancy
export const PREGNANCY_TOTAL_WEEKS = 40;

// Storage keys
export const STORAGE_KEYS = {
  AUTH: 'nurtureai-auth',
  CHAT: 'nurtureai-chat',
  TRACKING: 'nurtureai-tracking',
  SUBSCRIPTION: 'nurtureai-subscription',
  ONBOARDING: 'nurtureai-onboarding',
} as const;
