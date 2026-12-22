import { type PregnancyWeekInfo } from '@/types/common';

type WeekEntry = Omit<PregnancyWeekInfo, 'week' | 'fruitName'>;

/**
 * Clinical fetal measurement and development reference for weeks 4–42.
 * Weeks 4–20 report crown–rump length (CRL); weeks 21–42 report crown–heel length (CHL),
 * which explains the apparent jump in length between weeks 20 and 21.
 * Size comparisons are optional and ordered monotonically by approximate weight/volume.
 */
const WEEK_DATA: Record<number, WeekEntry> = {
  4:  { comparisonName: 'Poppy seed',       babyLength: '0.1 cm',   babyWeight: '<1 g',    lengthBasis: 'crl', description: 'Embryonic cells divide into layers that form early support structures.' },
  5:  { comparisonName: 'Sesame seed',      babyLength: '0.2 cm',   babyWeight: '<1 g',    lengthBasis: 'crl', description: 'The neural tube and early cardiac tube begin forming.' },
  6:  { comparisonName: 'Lentil',           babyLength: '0.6 cm',   babyWeight: '<1 g',    lengthBasis: 'crl', description: 'Early facial features and limb buds begin to develop.' },
  7:  { comparisonName: 'Blueberry',        babyLength: '1.3 cm',   babyWeight: '<1 g',    lengthBasis: 'crl', description: 'Brain hemispheres and major organ systems continue forming.' },
  8:  { comparisonName: 'Raspberry',        babyLength: '1.6 cm',   babyWeight: '1 g',     lengthBasis: 'crl', description: 'Digits begin to differentiate; basic eye and ear structures appear.' },
  9:  { comparisonName: 'Cherry',           babyLength: '2.3 cm',   babyWeight: '2 g',     lengthBasis: 'crl', description: 'All primary organ systems are established and continue maturing.' },
  10: { comparisonName: 'Strawberry',       babyLength: '3.1 cm',   babyWeight: '4 g',     lengthBasis: 'crl', description: 'Transition from embryo to fetus; early cartilage and bone tissue form.' },
  11: { comparisonName: 'Lime',             babyLength: '4.1 cm',   babyWeight: '7 g',     lengthBasis: 'crl', description: 'Rapid growth phase begins; tooth buds and fingernails start forming.' },
  12: { comparisonName: 'Plum',             babyLength: '5.4 cm',   babyWeight: '14 g',    lengthBasis: 'crl', description: 'Early reflex movements begin as neuromuscular pathways develop.' },
  13: { comparisonName: 'Peach',            babyLength: '7.4 cm',   babyWeight: '23 g',    lengthBasis: 'crl', description: 'Vocal cords and fingerprints develop; second trimester begins.' },
  14: { comparisonName: 'Lemon',            babyLength: '8.7 cm',   babyWeight: '43 g',    lengthBasis: 'crl', description: 'Neck elongates and facial muscles begin practicing small movements.' },
  15: { comparisonName: 'Apple',            babyLength: '10 cm',    babyWeight: '70 g',    lengthBasis: 'crl', description: 'Lower limbs grow longer than arms; bone ossification continues.' },
  16: { comparisonName: 'Avocado',          babyLength: '12 cm',    babyWeight: '100 g',   lengthBasis: 'crl', description: 'Inner ear structures mature and sensitivity to low-frequency sound begins.' },
  17: { comparisonName: 'Pear',             babyLength: '13 cm',    babyWeight: '140 g',   lengthBasis: 'crl', description: 'Cartilage gradually hardens into bone; early adipose tissue develops.' },
  18: { comparisonName: 'Bell pepper',      babyLength: '14 cm',    babyWeight: '190 g',   lengthBasis: 'crl', description: 'Myelin begins forming around nerves; some people notice early movements.' },
  19: { comparisonName: 'Mango',            babyLength: '15 cm',    babyWeight: '240 g',   lengthBasis: 'crl', description: 'Sensory processing regions of the brain continue developing.' },
  20: { comparisonName: 'Banana',           babyLength: '16 cm',    babyWeight: '300 g',   lengthBasis: 'crl', description: 'Midpoint of a 40-week timeline. Weeks 21+ switch from crown–rump (CRL) to head–heel (CHL) length.' },
  21: { comparisonName: 'Small carrot',     babyLength: '27 cm',    babyWeight: '360 g',   lengthBasis: 'chl', description: 'Head–heel length measurement begins. Eyebrows, eyelids, and digestive reflexes develop.' },
  22: { comparisonName: 'Papaya',           babyLength: '28 cm',    babyWeight: '430 g',   lengthBasis: 'chl', description: 'Eyes are formed, though iris pigment continues developing.' },
  23: { comparisonName: 'Grapefruit',       babyLength: '29 cm',    babyWeight: '500 g',   lengthBasis: 'chl', description: 'Lung blood vessels branch further; responses to external sounds increase.' },
  24: { comparisonName: 'Ear of corn',      babyLength: '30 cm',    babyWeight: '600 g',   lengthBasis: 'chl', description: 'Airway branches continue maturing and sleep–wake cycles emerge.' },
  25: { comparisonName: 'Rutabaga',         babyLength: '34 cm',    babyWeight: '660 g',   lengthBasis: 'chl', description: 'Subcutaneous fat continues accumulating for temperature regulation.' },
  26: { comparisonName: 'Cauliflower',      babyLength: '35 cm',    babyWeight: '760 g',   lengthBasis: 'chl', description: 'Eyelids begin opening and surfactant production starts in the lungs.' },
  27: { comparisonName: 'Cabbage',          babyLength: '36 cm',    babyWeight: '875 g',   lengthBasis: 'chl', description: 'Cortical brain activity increases steadily heading into the third trimester.' },
  28: { comparisonName: 'Eggplant',         babyLength: '37 cm',    babyWeight: '1.0 kg',  lengthBasis: 'chl', description: 'Third trimester begins. Eyes blink regularly and REM sleep cycles appear.' },
  29: { comparisonName: 'Butternut squash', babyLength: '38 cm',    babyWeight: '1.15 kg', lengthBasis: 'chl', description: 'Muscles and lung tissue continue strengthening.' },
  30: { comparisonName: 'Coconut',          babyLength: '39 cm',    babyWeight: '1.3 kg',  lengthBasis: 'chl', description: 'Steady weight gain supports ongoing nervous system maturation.' },
  31: { comparisonName: 'Pineapple',        babyLength: '41 cm',    babyWeight: '1.5 kg',  lengthBasis: 'chl', description: 'Major sensory pathways are active and coordinating responses.' },
  32: { comparisonName: 'Squash',           babyLength: '42 cm',    babyWeight: '1.7 kg',  lengthBasis: 'chl', description: 'Fingernails and toenails are formed; fat stores continue building.' },
  33: { comparisonName: 'Honeydew',         babyLength: '44 cm',    babyWeight: '1.9 kg',  lengthBasis: 'chl', description: 'Bones harden further while skull plates remain flexible for delivery.' },
  34: { comparisonName: 'Cantaloupe',       babyLength: '45 cm',    babyWeight: '2.1 kg',  lengthBasis: 'chl', description: 'Central nervous system and respiratory maturation continue.' },
  35: { comparisonName: 'Small watermelon', babyLength: '46 cm',    babyWeight: '2.4 kg',  lengthBasis: 'chl', description: 'Kidneys are developed and liver processing increases.' },
  36: { comparisonName: 'Medium melon',     babyLength: '47 cm',    babyWeight: '2.6 kg',  lengthBasis: 'chl', description: 'Steady weight gain continues, averaging roughly 25–30 g per day in singletons.' },
  37: { comparisonName: 'Large melon',      babyLength: '48 cm',    babyWeight: '2.9 kg',  lengthBasis: 'chl', description: 'Early term for singletons; many twin pregnancies plan delivery around weeks 36–37.' },
  38: { comparisonName: 'Watermelon',       babyLength: '49 cm',    babyWeight: '3.1 kg',  lengthBasis: 'chl', description: 'Organ systems are generally mature and preparing for life outside the uterus.' },
  39: { comparisonName: 'Large watermelon', babyLength: '50 cm',    babyWeight: '3.3 kg',  lengthBasis: 'chl', description: 'Full-term window for singleton pregnancies begins.' },
  40: { comparisonName: 'Pumpkin',          babyLength: '51 cm',    babyWeight: '3.5 kg',  lengthBasis: 'chl', description: 'Estimated 40-week due date. Only about 4% of births happen on the exact date; many singletons arrive between weeks 39 and 42.' },
  41: { comparisonName: 'Pumpkin',          babyLength: '51–52 cm', babyWeight: '3.6 kg',  lengthBasis: 'chl', description: 'Late-term waiting window. Continue noticing movement patterns and attending provider check-ins.' },
  42: { comparisonName: 'Pumpkin',          babyLength: '52 cm',    babyWeight: '3.7 kg',  lengthBasis: 'chl', description: 'Post-term check-in week. Discuss routine monitoring and next steps with your healthcare provider.' },
};

/**
 * Get clinical pregnancy week info (clamped to weeks 4–42).
 * `fruitName` mirrors `comparisonName` for backwards compatibility.
 */
export function getWeekInfo(week: number): PregnancyWeekInfo {
  const clamped = Math.max(4, Math.min(Math.floor(week), 42));
  const data = WEEK_DATA[clamped] ?? WEEK_DATA[4];
  return {
    week: clamped,
    fruitName: data.comparisonName,
    ...data,
  };
}

/**
 * Concise, calm multiples-specific clinical note for a given gestational week.
 */
export function getMultipleWeekNote(week: number, babyCount: 1 | 2 | 3): string | null {
  if (babyCount === 1) return null;
  const label = babyCount === 2 ? 'Twin' : 'Triplet';
  if (week <= 13) {
    return `${label} pregnancy note: early ultrasound helps confirm chorionicity (shared vs. separate placentas), which guides how often scans are scheduled.`;
  }
  if (week <= 27) {
    return `${label} pregnancy note: ultrasound growth checks typically happen more often than in singleton pregnancies to track each baby individually.`;
  }
  if (babyCount === 2) {
    if (week >= 36) {
      return 'Twin pregnancies commonly deliver around weeks 36–37. Keep in close contact with your OB or MFM regarding monitoring and your birth plan.';
    }
    return 'In the third trimester, twin pregnancies typically have more frequent monitoring, and delivery is often planned around weeks 36–37. Track movements separately for each baby.';
  }
  if (week >= 32) {
    return 'Triplet pregnancies commonly deliver around weeks 32–34. Follow your OB/MFM monitoring schedule closely.';
  }
  return 'Triplet pregnancies typically require closer monitoring and earlier birth planning (often weeks 32–34). Track movements separately for each baby.';
}

export interface LaborSignItem {
  id: string;
  title: string;
  detail: string;
  urgent?: boolean;
}

/**
 * Calm, educational signs-of-labor checklist for waiting mode.
 */
export const LABOR_SIGNS_GUIDE: readonly LaborSignItem[] = [
  {
    id: 'contractions',
    title: 'Regular, strengthening contractions',
    detail: 'Unlike Braxton Hicks, true contractions follow a steady rhythm, grow closer together, and do not ease with rest or water. Many providers share the 5-1-1 guideline as a general reference.',
  },
  {
    id: 'water',
    title: 'Water breaking or steady leak',
    detail: 'A sudden gush or continuous trickle of clear or pale fluid. Note the time and color, and call your provider or maternity unit.',
  },
  {
    id: 'bloody_show',
    title: 'Mucus plug or light bloody show',
    detail: 'Thick, pink- or brown-tinged mucus can appear hours or days before labor begins.',
  },
  {
    id: 'pressure',
    title: 'Lower back ache or pelvic pressure',
    detail: 'A steady low ache or wave-like cramping as baby settles deeper into the pelvis.',
  },
  {
    id: 'call_now',
    title: 'When to contact your provider promptly',
    detail: 'Reach out right away for noticeably fewer baby movements, heavy bright-red bleeding, fever, severe headache, vision changes, or greenish/brown fluid.',
    urgent: true,
  },
] as const;

export const COMMON_SYMPTOMS = [
  'Nausea',
  'Fatigue',
  'Headache',
  'Back pain',
  'Cramping',
  'Bloating',
  'Mood swings',
  'Heartburn',
  'Insomnia',
  'Swelling',
  'Dizziness',
  'Breast tenderness',
] as const;

export const PRENATAL_VITAMINS = [
  'Folic Acid',
  'Iron',
  'Calcium',
  'Vitamin D',
  'DHA/Omega-3',
  'Prenatal Multi',
] as const;

export const DIETARY_PREFERENCES = [
  'Omnivore',
  'Vegetarian',
  'Vegan',
  'Pescatarian',
  'Keto',
  'Gluten-free',
  'Dairy-free',
  'Halal',
  'Kosher',
] as const;

export const HEALTH_CONDITIONS = [
  'Gestational diabetes',
  'Preeclampsia',
  'Anemia',
  'Thyroid disorder',
  'High blood pressure',
  'Morning sickness (severe)',
  'None of the above',
] as const;

export function hasGdmCondition(conditions?: readonly string[] | null): boolean {
  if (!conditions?.length) return false;
  return conditions.some((c) => c.toLowerCase().includes('gestational diabetes'));
}

export function hasHypertensionCondition(conditions?: readonly string[] | null): boolean {
  if (!conditions?.length) return false;
  return conditions.some((c) => {
    const lower = c.toLowerCase();
    return lower.includes('preeclampsia') || lower.includes('high blood pressure');
  });
}

export const LOSS_SUPPORT_GUIDANCE = [
  {
    title: 'Take things at your own pace',
    detail: 'All prenatal notifications and milestone countdowns are paused. Your past logs remain private and exportable, and you can delete them whenever you choose.',
  },
  {
    title: 'Medical follow-up',
    detail: 'If you experience heavy bleeding, fever, severe pain, or dizziness, contact your healthcare provider or local emergency services promptly.',
  },
  {
    title: 'Finding support',
    detail: 'You do not have to carry this alone. Consider reaching out to a trusted person, your OB-GYN or midwife, or a local pregnancy-loss support organization in your country.',
  },
] as const;
