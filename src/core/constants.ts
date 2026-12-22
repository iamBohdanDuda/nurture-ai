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

// Pregnancy gestational age baseline (always 40+0 / 280d to match clinical ultrasound charts)
export const PREGNANCY_TOTAL_WEEKS = 40;
export const PREGNANCY_TOTAL_DAYS = 280;
export const PREGNANCY_MAX_WAITING_WEEKS = 42;
export const PREGNANCY_MAX_TRACKED_WEEKS = 44;
export const MIN_ULTRASOUND_GA_DAYS = 28; // 4+0
export const MAX_ULTRASOUND_GA_DAYS = 294; // 42+0

// General educational delivery-planning windows (do not replace individualized OB/MFM guidance)
export const DELIVERY_WINDOWS = {
  singleton: { minWeek: 39, maxWeek: 40, label: '39–40 weeks' },
  twins: {
    default: { minWeek: 36, maxWeek: 37, label: '36–37 weeks' },
    dcda: { minWeek: 37, maxWeek: 38, label: '37–38 weeks' },
    mcda: { minWeek: 36, maxWeek: 37, label: '36–37 weeks' },
    mcma: { minWeek: 32, maxWeek: 34, label: '32–34 weeks' },
  },
  triplets: { minWeek: 32, maxWeek: 34, label: '32–34 weeks' },
} as const;

// General ADA / ACOG educational GDM reference upper limits (mg/dL); users can override with clinician targets
export const DEFAULT_GLUCOSE_TARGETS_MGDL = {
  fasting_max_mgdl: 95,
  post_1h_max_mgdl: 140,
  post_2h_max_mgdl: 120,
  low_mgdl: 70,
} as const;

// General ACOG educational blood pressure thresholds in pregnancy
export const BP_THRESHOLDS = {
  elevatedSystolic: 120,
  providerSystolic: 140,
  providerDiastolic: 90,
  urgentSystolic: 160,
  urgentDiastolic: 110,
} as const;

// Storage keys
export const STORAGE_KEYS = {
  AUTH: 'nurtureai-auth',
  CHAT: 'nurtureai-chat',
  TRACKING: 'nurtureai-tracking',
  SUBSCRIPTION: 'nurtureai-subscription',
  ONBOARDING: 'nurtureai-onboarding',
} as const;
