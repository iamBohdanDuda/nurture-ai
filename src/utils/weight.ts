export type WeightUnit = 'kg' | 'lbs';
export type BmiCategory = 'underweight' | 'normal' | 'overweight' | 'obese';

const KG_PER_LB = 0.45359237;

export const WEIGHT_RANGE_KG = { min: 25, max: 350 };
export const HEIGHT_RANGE_CM = { min: 100, max: 230 };

export function toKg(value: number, unit: WeightUnit): number {
  if (unit !== 'lbs') return value;
  return Math.round(value * KG_PER_LB * 100) / 100;
}

export function fromKg(kg: number, unit: WeightUnit): number {
  return unit === 'lbs' ? kg / KG_PER_LB : kg;
}

export function formatWeight(kg: number, unit: WeightUnit): string {
  const value = Number(fromKg(kg, unit).toFixed(1));
  return `${value} ${unit}`;
}

export function calculateBmi(weightKg: number, heightCm: number): number | null {
  if (!Number.isFinite(weightKg) || !Number.isFinite(heightCm) || weightKg <= 0 || heightCm <= 0) {
    return null;
  }
  const heightM = heightCm / 100;
  return Math.round((weightKg / (heightM * heightM)) * 10) / 10;
}

export function getBmiCategory(bmi: number): BmiCategory {
  if (bmi < 18.5) return 'underweight';
  if (bmi < 25) return 'normal';
  if (bmi < 30) return 'overweight';
  return 'obese';
}

export interface WeightGainRangeKg {
  minKg: number;
  maxKg: number;
  targetWeek: number;
  provisional: boolean;
  label: string;
  note: string;
}

/**
 * IOM / NAM 2009 total pregnancy weight gain reference bands (kg).
 * Twin ranges are provisional; triplet pregnancies have no standardized IOM band.
 */
export function getWeightGainTargetRange(
  bmiCategory: BmiCategory,
  babyCount: 1 | 2 | 3
): WeightGainRangeKg | null {
  if (babyCount === 3) return null;

  if (babyCount === 2) {
    if (bmiCategory === 'normal') {
      return {
        minKg: 17,
        maxKg: 25,
        targetWeek: 37,
        provisional: true,
        label: 'IOM twin provisional range',
        note: 'Based on normal pre-pregnancy BMI for full-term twins (~37w). Confirm individualized goals with your provider.',
      };
    }
    if (bmiCategory === 'overweight') {
      return {
        minKg: 14,
        maxKg: 23,
        targetWeek: 37,
        provisional: true,
        label: 'IOM twin provisional range',
        note: 'Based on overweight pre-pregnancy BMI for twins (~37w). Confirm individualized goals with your provider.',
      };
    }
    if (bmiCategory === 'obese') {
      return {
        minKg: 11,
        maxKg: 19,
        targetWeek: 37,
        provisional: true,
        label: 'IOM twin provisional range',
        note: 'Based on obese pre-pregnancy BMI for twins (~37w). Confirm individualized goals with your provider.',
      };
    }
    return null;
  }

  const singleton: Record<BmiCategory, [number, number]> = {
    underweight: [12.5, 18],
    normal: [11.5, 16],
    overweight: [7, 11.5],
    obese: [5, 9],
  };
  const [minKg, maxKg] = singleton[bmiCategory];
  return {
    minKg,
    maxKg,
    targetWeek: 40,
    provisional: false,
    label: 'IOM singleton reference range',
    note: `Based on ${bmiCategory} pre-pregnancy BMI over 40 weeks. Confirm individualized goals with your provider.`,
  };
}

/**
 * Estimates expected gain envelope at a given gestational week.
 * Models slower 1st-trimester gain (~10% of total by week 13) followed by linear 2nd/3rd trimester gain.
 */
export function getExpectedGainAtWeek(week: number, range: WeightGainRangeKg): {
  minKg: number;
  maxKg: number;
} {
  const w = Math.max(0, Math.min(week, range.targetWeek));
  const fraction =
    w <= 13
      ? (w / 13) * 0.1
      : 0.1 + ((w - 13) / Math.max(1, range.targetWeek - 13)) * 0.9;
  return {
    minKg: Math.round(range.minKg * fraction * 10) / 10,
    maxKg: Math.round(range.maxKg * fraction * 10) / 10,
  };
}
