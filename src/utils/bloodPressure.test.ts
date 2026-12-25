import { classifyBloodPressure, formatBloodPressure, getBloodPressureNotice } from './bloodPressure';

describe('bloodPressure utilities', () => {
  it('classifies readings according to general pregnancy thresholds', () => {
    expect(classifyBloodPressure(115, 72)).toBe('normal');
    expect(classifyBloodPressure(126, 78)).toBe('elevated');
    expect(classifyBloodPressure(142, 92)).toBe('high_call_provider');
    expect(classifyBloodPressure(142, 92, ['Severe headache'])).toBe('urgent_seek_care');
    expect(classifyBloodPressure(162, 108)).toBe('urgent_seek_care');
    expect(classifyBloodPressure(138, 112)).toBe('urgent_seek_care');
  });

  it('never calls a reading normal when a warning symptom is ticked', () => {
    expect(classifyBloodPressure(138, 88, ['Severe headache'])).toBe('high_call_provider');
    expect(classifyBloodPressure(112, 70, ['Vision changes'])).toBe('high_call_provider');
  });

  it('returns notices only for elevated clinical follow-up levels', () => {
    expect(getBloodPressureNotice('normal')).toBeNull();
    expect(getBloodPressureNotice('elevated')).toBeNull();
    expect(getBloodPressureNotice('high_call_provider')?.title).toContain('provider');
    expect(getBloodPressureNotice('urgent_seek_care')?.title).toContain('right away');
  });

  it('formats readings with optional pulse', () => {
    expect(formatBloodPressure(118, 76)).toBe('118/76 mmHg');
    expect(formatBloodPressure(118, 76, 82)).toBe('118/76 mmHg · 82 bpm');
  });
});
