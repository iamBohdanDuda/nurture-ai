import { BP_THRESHOLDS } from '@/core/constants';

export type BloodPressureLevel = 'normal' | 'elevated' | 'high_call_provider' | 'urgent_seek_care';

export const PREECLAMPSIA_SYMPTOM_OPTIONS = [
  'Severe headache',
  'Vision changes',
  'Upper-right pain',
  'Sudden swelling',
  'Shortness of breath',
] as const;

export const BP_POSITION_OPTIONS = [
  { value: 'seated', label: 'Seated' },
  { value: 'left_side', label: 'Left side' },
  { value: 'standing', label: 'Standing' },
] as const;

/**
 * Educational pregnancy blood pressure classification based on general ACOG thresholds.
 * Not a clinical diagnostic tool.
 */
export function classifyBloodPressure(
  systolic: number,
  diastolic: number,
  symptoms: readonly string[] = []
): BloodPressureLevel {
  if (
    systolic >= BP_THRESHOLDS.urgentSystolic ||
    diastolic >= BP_THRESHOLDS.urgentDiastolic
  ) {
    return 'urgent_seek_care';
  }
  if (
    systolic >= BP_THRESHOLDS.providerSystolic ||
    diastolic >= BP_THRESHOLDS.providerDiastolic
  ) {
    return symptoms.length > 0 ? 'urgent_seek_care' : 'high_call_provider';
  }
  // Preeclampsia warning signs matter at any reading, so they are never shown as "normal".
  if (symptoms.length > 0) {
    return 'high_call_provider';
  }
  if (systolic >= BP_THRESHOLDS.elevatedSystolic) {
    return 'elevated';
  }
  return 'normal';
}

export function getBloodPressureNotice(level: BloodPressureLevel): {
  title: string;
  body: string;
} | null {
  if (level === 'urgent_seek_care') {
    return {
      title: 'Contact your provider or urgent care right away',
      body: 'Readings of 160/110 mmHg or higher, or elevated blood pressure with headache, vision changes, upper-right abdominal pain, shortness of breath, or sudden swelling, need prompt medical evaluation.',
    };
  }
  if (level === 'high_call_provider') {
    return {
      title: 'Contact your provider about this reading',
      body: 'General pregnancy guidelines advise contacting your OB-GYN or midwife for readings of 140/90 mmHg or higher, and for severe headache, vision changes, upper-right abdominal pain, shortness of breath, or sudden swelling at any reading. If symptoms are severe or getting worse, seek urgent care.',
    };
  }
  return null;
}

export function formatBloodPressure(
  systolic: number,
  diastolic: number,
  pulse?: number | null
): string {
  const base = `${systolic}/${diastolic} mmHg`;
  return pulse ? `${base} · ${pulse} bpm` : base;
}
