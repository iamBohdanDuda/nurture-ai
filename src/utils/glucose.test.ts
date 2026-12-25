import {
  classifyGlucoseReading,
  formatGlucose,
  mgdlToMmol,
  mmolToMgdl,
  resolveGlucoseTargets,
  toMgdl,
} from './glucose';

describe('glucose utilities', () => {
  it('converts cleanly between mg/dL and mmol/L', () => {
    expect(mgdlToMmol(95)).toBeCloseTo(5.3, 1);
    expect(mgdlToMmol(140)).toBeCloseTo(7.8, 1);
    expect(mmolToMgdl(5.3)).toBeCloseTo(95.5, 0);
    expect(toMgdl(7.0, 'mmol/L')).toBeCloseTo(126.1, 0);
    expect(toMgdl(118, 'mg/dL')).toBe(118);
  });

  it('formats values using the active unit', () => {
    expect(formatGlucose(118, 'mg/dL')).toBe('118 mg/dL');
    expect(formatGlucose(126, 'mmol/L')).toBe('7.0 mmol/L');
  });

  it('classifies readings against defaults and custom clinician targets', () => {
    expect(classifyGlucoseReading(92, 'fasting')).toBe('within_reference');
    expect(classifyGlucoseReading(99, 'fasting')).toBe('above_reference');
    expect(classifyGlucoseReading(145, 'post_1h')).toBe('above_reference');
    expect(classifyGlucoseReading(118, 'post_2h')).toBe('within_reference');
    expect(classifyGlucoseReading(65, 'pre_meal')).toBe('below_reference');
  });

  it('does not flag an mmol/L reading that is exactly at the limit', () => {
    const at = (mmol: number, context: 'fasting' | 'post_1h' | 'post_2h') =>
      classifyGlucoseReading(toMgdl(mmol, 'mmol/L'), context, undefined, 'mmol/L');
    expect(at(5.3, 'fasting')).toBe('within_reference');
    expect(at(7.8, 'post_1h')).toBe('within_reference');
    expect(at(6.7, 'post_2h')).toBe('within_reference');
    expect(at(5.4, 'fasting')).toBe('above_reference');
    expect(at(3.9, 'fasting')).toBe('within_reference');
    expect(at(3.8, 'fasting')).toBe('below_reference');

    const custom = resolveGlucoseTargets({ fasting_max_mgdl: 90, post_1h_max_mgdl: 130, post_2h_max_mgdl: 115, low_mgdl: 70 });
    expect(classifyGlucoseReading(92, 'fasting', custom)).toBe('above_reference');
    expect(classifyGlucoseReading(135, 'post_1h', custom)).toBe('above_reference');
  });
});
