import { calculateBmi, getBmiCategory, getExpectedGainAtWeek, getWeightGainTargetRange } from './weight';

describe('weight multiples & IOM utilities', () => {
  it('calculates BMI and category', () => {
    expect(calculateBmi(65, 168)).toBe(23);
    expect(getBmiCategory(23)).toBe('normal');
    expect(getBmiCategory(17.5)).toBe('underweight');
    expect(getBmiCategory(27)).toBe('overweight');
    expect(getBmiCategory(32)).toBe('obese');
  });

  it('returns adapted IOM ranges for singletons and twins, and null for triplets', () => {
    expect(getWeightGainTargetRange('normal', 1)).toMatchObject({ minKg: 11.5, maxKg: 16, targetWeek: 40 });
    expect(getWeightGainTargetRange('normal', 2)).toMatchObject({ minKg: 17, maxKg: 25, targetWeek: 37, provisional: true });
    expect(getWeightGainTargetRange('normal', 3)).toBeNull();
  });

  it('computes progressive expected weight gain envelope', () => {
    const range = getWeightGainTargetRange('normal', 2)!;
    const w13 = getExpectedGainAtWeek(13, range);
    const w37 = getExpectedGainAtWeek(37, range);
    expect(w13.minKg).toBeLessThan(w37.minKg);
    expect(w37.maxKg).toBe(25);
  });
});
