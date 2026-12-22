export type WeightUnit = 'kg' | 'lbs';

const KG_PER_LB = 0.45359237;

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
