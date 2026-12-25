import {
  buildDoctorReportCsv,
  buildDoctorReportHtml,
  buildDoctorReportText,
  computeDoctorReportStats,
  type DoctorReportInput,
} from './doctorReport';
import { DEFAULT_GLUCOSE_TARGETS_MGDL } from '@/core/constants';

const now = new Date('2026-12-22T12:00:00.000Z');

const baseInput: DoctorReportInput = {
  generatedAt: now,
  rangeDays: 14,
  patientName: 'Alex',
  gestationalLabel: '30+2',
  dueDateLabel: 'Mar 1, 2027',
  datingLabel: 'OB-Locked Ultrasound',
  babyCount: 2,
  babyLabels: ['Baby A', 'Baby B'],
  healthConditions: ['Gestational diabetes', 'High blood pressure'],
  medicalNotes: 'Penicillin allergy',
  glucoseUnit: 'mg/dL',
  glucoseTargets: { ...DEFAULT_GLUCOSE_TARGETS_MGDL },
  weightUnit: 'kg',
  sections: { glucose: true, bloodPressure: true, weight: true, kicks: true, symptoms: true },
  glucoseLogs: [
    {
      id: 'g1',
      user_id: 'u1',
      value_mgdl: 98,
      measurement_context: 'fasting',
      meal_log_id: null,
      carbs_g: null,
      pregnancy_week: 30,
      notes: null,
      logged_at: '2026-12-22T07:00:00.000Z',
    },
    {
      id: 'g2',
      user_id: 'u1',
      value_mgdl: 128,
      measurement_context: 'post_1h',
      meal_log_id: 'm1',
      carbs_g: 42,
      pregnancy_week: 30,
      notes: null,
      logged_at: '2026-12-22T09:00:00.000Z',
    },
  ],
  mealLogs: [
    {
      id: 'm1',
      user_id: 'u1',
      meal_name: 'Oats & berries',
      description: null,
      calories: 320,
      protein_g: 12,
      carbs_g: 42,
      fat_g: 8,
      photo_url: null,
      is_pregnancy_safe: true,
      safety_analysis: null,
      logged_at: '2026-12-22T08:00:00.000Z',
    },
  ],
  bloodPressureLogs: [
    {
      id: 'bp1',
      user_id: 'u1',
      systolic_mmhg: 146,
      diastolic_mmhg: 92,
      pulse_bpm: 84,
      position: 'seated',
      symptoms: ['Severe headache'],
      pregnancy_week: 30,
      notes: null,
      logged_at: '2026-12-22T10:00:00.000Z',
    },
  ],
  weightLogs: [
    { id: 'w1', user_id: 'u1', weight_kg: 72, pregnancy_week: 29, notes: null, logged_at: '2026-12-15T08:00:00.000Z' },
    { id: 'w2', user_id: 'u1', weight_kg: 73.2, pregnancy_week: 30, notes: null, logged_at: '2026-12-22T08:00:00.000Z' },
  ],
  kickLogs: [
    { id: 'k1', user_id: 'u1', kick_count: 10, duration_seconds: 900, pregnancy_week: 30, baby_label: 'Baby A', session_id: 's1', notes: null, logged_at: '2026-12-22T11:00:00.000Z' },
    { id: 'k2', user_id: 'u1', kick_count: 8, duration_seconds: 900, pregnancy_week: 30, baby_label: 'Baby B', session_id: 's1', notes: null, logged_at: '2026-12-22T11:00:00.000Z' },
  ],
  symptomLogs: [
    { id: 'sy1', user_id: 'u1', symptom_name: 'Swelling', severity: 3, pregnancy_week: 30, notes: null, logged_at: '2026-12-22T10:00:00.000Z' },
  ],
};

describe('doctorReport utilities', () => {
  it('computes accurate summary statistics including per-baby kicks', () => {
    const stats = computeDoctorReportStats(baseInput);
    expect(stats.avgFastingMgdl).toBe(98);
    expect(stats.avgPost1hMgdl).toBe(128);
    expect(stats.glucoseAboveRefCount).toBe(1);
    expect(stats.bpFlaggedCount).toBe(1);
    expect(stats.peakBp).toMatchObject({ systolic: 146, diastolic: 92 });
    expect(stats.weightDeltaKg).toBe(1.2);
    expect(stats.kickCountByBaby['Baby A']).toEqual({ sessions: 1, totalKicks: 10 });
    expect(stats.kickCountByBaby['Baby B']).toEqual({ sessions: 1, totalKicks: 8 });
  });

  it('generates text, CSV, and printable HTML containing linked meals and disclaimer', () => {
    const text = buildDoctorReportText(baseInput);
    const csv = buildDoctorReportCsv(baseInput);
    const html = buildDoctorReportHtml(baseInput);

    expect(text).toContain('Oats & berries');
    expect(text).toContain('Baby A: 1 sessions, 10 total kicks');
    expect(text).toContain('not a cleared medical device');

    expect(csv).toContain('date,type,context_or_baby,value,unit,secondary,notes');
    expect(csv).toContain('Baby B');
    expect(csv).toContain('146/92');

    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('146/92 mmHg');
    expect(html).toContain('Oats &amp; berries');
  });

  it('includes allergies and notes, escaped in the PDF', () => {
    const input = { ...baseInput, medicalNotes: 'Penicillin <severe>' };
    expect(buildDoctorReportText(input)).toContain('Allergies & medical notes: Penicillin <severe>');
    expect(buildDoctorReportHtml(input)).toContain('Penicillin &lt;severe&gt;');
    expect(buildDoctorReportText({ ...baseInput, medicalNotes: null })).not.toContain('Allergies');
  });

  it('lists every reading in the text version', () => {
    const glucoseLogs = Array.from({ length: 60 }, (_, index) => ({ ...baseInput.glucoseLogs[0], id: `g-${index}` }));
    const text = buildDoctorReportText({ ...baseInput, glucoseLogs });
    expect(text.match(/\| Fasting \|/g)).toHaveLength(60);
  });

  it('writes local dates in the CSV', () => {
    const late = new Date(2026, 11, 21, 23, 30);
    const csv = buildDoctorReportCsv({
      ...baseInput,
      weightLogs: [{ ...baseInput.weightLogs[0], logged_at: late.toISOString() }],
    });
    expect(csv).toContain('2026-12-21 23:30,weight');
  });
});
