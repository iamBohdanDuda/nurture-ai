import { format } from 'date-fns';
import {
  type BloodPressureLog,
  type GlucoseLog,
  type GlucoseUnit,
  type KickLog,
  type MealLog,
  type SymptomLog,
  type WeightLog,
} from '@/types/database';
import {
  classifyGlucoseReading,
  formatGlucose,
  getGlucoseContextLabel,
  type GlucoseTargetsMgdl,
} from './glucose';
import { classifyBloodPressure } from './bloodPressure';
import { formatWeight, type WeightUnit } from './weight';
import theme from '@/theme/theme';

const { colors } = theme;

export interface DoctorReportSections {
  glucose: boolean;
  bloodPressure: boolean;
  weight: boolean;
  kicks: boolean;
  symptoms: boolean;
}

export interface DoctorReportInput {
  generatedAt?: Date;
  rangeDays: 7 | 14 | 30;
  patientName: string;
  gestationalLabel: string;
  dueDateLabel: string;
  datingLabel: string;
  babyCount: 1 | 2 | 3;
  babyLabels: string[];
  healthConditions: string[];
  /** Allergies and medical notes from the pregnancy card. */
  medicalNotes: string | null;
  glucoseUnit: GlucoseUnit;
  glucoseTargets: GlucoseTargetsMgdl;
  weightUnit: WeightUnit;
  sections: DoctorReportSections;
  glucoseLogs: GlucoseLog[];
  mealLogs: MealLog[];
  bloodPressureLogs: BloodPressureLog[];
  weightLogs: WeightLog[];
  kickLogs: KickLog[];
  symptomLogs: SymptomLog[];
}

export interface DoctorReportStats {
  glucoseCount: number;
  avgFastingMgdl: number | null;
  avgPost1hMgdl: number | null;
  avgPost2hMgdl: number | null;
  glucoseAboveRefCount: number;
  bpCount: number;
  avgSystolic: number | null;
  avgDiastolic: number | null;
  peakBp: { systolic: number; diastolic: number; loggedAt: string } | null;
  bpFlaggedCount: number;
  weightDeltaKg: number | null;
  kickCountByBaby: Record<string, { sessions: number; totalKicks: number }>;
  symptomCounts: Record<string, number>;
}

const avg = (values: number[]) =>
  values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null;

const escapeHtml = (raw: string) =>
  raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const csvCell = (raw: string | number | null | undefined) => {
  const str = String(raw ?? '');
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
};

// Local time, like the PDF and text versions: UTC puts a late-evening reading on the next day.
const csvDate = (iso: string) => format(new Date(iso), 'yyyy-MM-dd HH:mm');

export function filterLogsByDays<T extends { logged_at: string }>(
  logs: T[],
  days: number,
  now = new Date()
): T[] {
  const cutoff = now.getTime() - days * 24 * 60 * 60 * 1000;
  return logs
    .filter((item) => {
      const ts = new Date(item.logged_at).getTime();
      return Number.isFinite(ts) && ts >= cutoff;
    })
    .sort((a, b) => new Date(b.logged_at).getTime() - new Date(a.logged_at).getTime());
}

export function computeDoctorReportStats(input: DoctorReportInput): DoctorReportStats {
  const now = input.generatedAt ?? new Date();
  const glucose = filterLogsByDays(input.glucoseLogs, input.rangeDays, now);
  const bp = filterLogsByDays(input.bloodPressureLogs, input.rangeDays, now);
  const weight = filterLogsByDays(input.weightLogs, input.rangeDays, now);
  const kicks = filterLogsByDays(input.kickLogs, input.rangeDays, now);
  const symptoms = filterLogsByDays(input.symptomLogs, input.rangeDays, now);

  const fastingVals = glucose.filter((g) => g.measurement_context === 'fasting').map((g) => Number(g.value_mgdl));
  const post1hVals = glucose.filter((g) => g.measurement_context === 'post_1h').map((g) => Number(g.value_mgdl));
  const post2hVals = glucose.filter((g) => g.measurement_context === 'post_2h').map((g) => Number(g.value_mgdl));
  const glucoseAboveRefCount = glucose.filter(
    (g) => classifyGlucoseReading(Number(g.value_mgdl), g.measurement_context, input.glucoseTargets, input.glucoseUnit) === 'above_reference'
  ).length;

  let peakBp: DoctorReportStats['peakBp'] = null;
  let bpFlaggedCount = 0;
  for (const row of bp) {
    if (!peakBp || row.systolic_mmhg > peakBp.systolic || (row.systolic_mmhg === peakBp.systolic && row.diastolic_mmhg > peakBp.diastolic)) {
      peakBp = { systolic: row.systolic_mmhg, diastolic: row.diastolic_mmhg, loggedAt: row.logged_at };
    }
    const level = classifyBloodPressure(row.systolic_mmhg, row.diastolic_mmhg, row.symptoms);
    if (level === 'high_call_provider' || level === 'urgent_seek_care') bpFlaggedCount++;
  }

  let weightDeltaKg: number | null = null;
  if (weight.length >= 2) {
    const newest = weight[0].weight_kg;
    const oldest = weight[weight.length - 1].weight_kg;
    weightDeltaKg = Math.round((newest - oldest) * 100) / 100;
  }

  const kickCountByBaby: DoctorReportStats['kickCountByBaby'] = {};
  for (const k of kicks) {
    const label = k.baby_label || 'Baby';
    if (!kickCountByBaby[label]) kickCountByBaby[label] = { sessions: 0, totalKicks: 0 };
    kickCountByBaby[label].sessions += 1;
    kickCountByBaby[label].totalKicks += k.kick_count;
  }

  const symptomCounts: Record<string, number> = {};
  for (const s of symptoms) {
    symptomCounts[s.symptom_name] = (symptomCounts[s.symptom_name] ?? 0) + 1;
  }

  return {
    glucoseCount: glucose.length,
    avgFastingMgdl: avg(fastingVals),
    avgPost1hMgdl: avg(post1hVals),
    avgPost2hMgdl: avg(post2hVals),
    glucoseAboveRefCount,
    bpCount: bp.length,
    avgSystolic: avg(bp.map((r) => r.systolic_mmhg)),
    avgDiastolic: avg(bp.map((r) => r.diastolic_mmhg)),
    peakBp,
    bpFlaggedCount,
    weightDeltaKg,
    kickCountByBaby,
    symptomCounts,
  };
}

const DISCLAIMER =
  'Self-logged informational summary prepared with NurtureAI. NurtureAI is not a cleared medical device and does not provide diagnosis or insulin/medication dosing. Verify readings directly with your healthcare provider.';

function mealNameMap(meals: MealLog[]): Map<string, string> {
  return new Map(meals.map((m) => [m.id, m.meal_name]));
}

export function buildDoctorReportText(input: DoctorReportInput): string {
  const now = input.generatedAt ?? new Date();
  const stats = computeDoctorReportStats(input);
  const meals = mealNameMap(input.mealLogs);
  const lines: string[] = [
    'NurtureAI Appointment Summary',
    `Generated: ${format(now, 'MMM d, yyyy HH:mm')}`,
    `Period: Last ${input.rangeDays} days`,
    `Name: ${input.patientName}`,
    `Gestational Age: Week ${input.gestationalLabel}`,
    `Dating: ${input.datingLabel} (Due: ${input.dueDateLabel})`,
    `Babies: ${input.babyCount} (${input.babyLabels.join(', ')})`,
  ];

  if (input.healthConditions.length > 0) {
    lines.push(`Conditions noted: ${input.healthConditions.join(', ')}`);
  }
  if (input.medicalNotes?.trim()) {
    lines.push(`Allergies & medical notes: ${input.medicalNotes.trim()}`);
  }

  if (input.sections.glucose) {
    const rows = filterLogsByDays(input.glucoseLogs, input.rangeDays, now);
    lines.push('', `--- Blood Glucose (${rows.length} readings, ${input.glucoseUnit}) ---`);
    if (stats.avgFastingMgdl !== null) lines.push(`Avg Fasting: ${formatGlucose(stats.avgFastingMgdl, input.glucoseUnit)}`);
    if (stats.avgPost1hMgdl !== null) lines.push(`Avg 1h Post-meal: ${formatGlucose(stats.avgPost1hMgdl, input.glucoseUnit)}`);
    if (stats.avgPost2hMgdl !== null) lines.push(`Avg 2h Post-meal: ${formatGlucose(stats.avgPost2hMgdl, input.glucoseUnit)}`);
    lines.push(`Above reference target: ${stats.glucoseAboveRefCount}`);
    for (const row of rows) {
      const meal = row.meal_log_id ? meals.get(row.meal_log_id) : undefined;
      lines.push(
        `• ${format(new Date(row.logged_at), 'MMM d HH:mm')} | ${getGlucoseContextLabel(row.measurement_context)} | ${formatGlucose(Number(row.value_mgdl), input.glucoseUnit)}${meal ? ` | Meal: ${meal}` : ''}${row.carbs_g != null ? ` (${row.carbs_g}g carbs)` : ''}`
      );
    }
  }

  if (input.sections.bloodPressure) {
    const rows = filterLogsByDays(input.bloodPressureLogs, input.rangeDays, now);
    lines.push('', `--- Blood Pressure (${rows.length} readings) ---`);
    if (stats.avgSystolic !== null && stats.avgDiastolic !== null) {
      lines.push(`Average: ${Math.round(stats.avgSystolic)}/${Math.round(stats.avgDiastolic)} mmHg`);
    }
    if (stats.peakBp) {
      lines.push(`Peak: ${stats.peakBp.systolic}/${stats.peakBp.diastolic} mmHg (${format(new Date(stats.peakBp.loggedAt), 'MMM d')})`);
    }
    lines.push(`Flagged (>=140/90 or warning symptoms): ${stats.bpFlaggedCount}`);
    for (const row of rows) {
      const sym = row.symptoms?.length ? ` | Symptoms: ${row.symptoms.join(', ')}` : '';
      lines.push(
        `• ${format(new Date(row.logged_at), 'MMM d HH:mm')} | ${row.systolic_mmhg}/${row.diastolic_mmhg} mmHg${row.pulse_bpm ? ` | Pulse ${row.pulse_bpm}` : ''}${sym}`
      );
    }
  }

  if (input.sections.weight) {
    const rows = filterLogsByDays(input.weightLogs, input.rangeDays, now);
    lines.push('', `--- Weight (${rows.length} entries) ---`);
    if (stats.weightDeltaKg !== null) {
      const sign = stats.weightDeltaKg >= 0 ? '+' : '';
      lines.push(`Change in period: ${sign}${formatWeight(stats.weightDeltaKg, input.weightUnit)}`);
    }
    for (const row of rows) {
      lines.push(`• ${format(new Date(row.logged_at), 'MMM d')} (W${row.pregnancy_week}): ${formatWeight(row.weight_kg, input.weightUnit)}`);
    }
  }

  if (input.sections.kicks) {
    const rows = filterLogsByDays(input.kickLogs, input.rangeDays, now);
    lines.push('', `--- Fetal Movement / Kicks (${rows.length} entries) ---`);
    for (const [baby, info] of Object.entries(stats.kickCountByBaby)) {
      lines.push(`${baby}: ${info.sessions} sessions, ${info.totalKicks} total kicks`);
    }
    for (const row of rows) {
      lines.push(
        `• ${format(new Date(row.logged_at), 'MMM d HH:mm')} | ${row.baby_label || 'Baby'}: ${row.kick_count} kicks in ${Math.round(row.duration_seconds / 60)} min`
      );
    }
  }

  if (input.sections.symptoms) {
    const rows = filterLogsByDays(input.symptomLogs, input.rangeDays, now);
    lines.push('', `--- Symptoms (${rows.length} entries) ---`);
    for (const [name, count] of Object.entries(stats.symptomCounts)) {
      lines.push(`• ${name}: ${count}x`);
    }
  }

  lines.push('', DISCLAIMER);
  return lines.join('\n');
}

export function buildDoctorReportCsv(input: DoctorReportInput): string {
  const now = input.generatedAt ?? new Date();
  const meals = mealNameMap(input.mealLogs);
  const rows: string[] = ['date,type,context_or_baby,value,unit,secondary,notes'];

  if (input.sections.glucose) {
    for (const g of filterLogsByDays(input.glucoseLogs, input.rangeDays, now)) {
      const meal = g.meal_log_id ? meals.get(g.meal_log_id) ?? '' : '';
      rows.push(
        [
          csvDate(g.logged_at),
          'glucose',
          g.measurement_context,
          formatGlucose(Number(g.value_mgdl), input.glucoseUnit).split(' ')[0],
          input.glucoseUnit,
          g.carbs_g != null ? `${g.carbs_g}g carbs` : '',
          [meal, g.notes ?? ''].filter(Boolean).join(' - '),
        ].map(csvCell).join(',')
      );
    }
  }

  if (input.sections.bloodPressure) {
    for (const b of filterLogsByDays(input.bloodPressureLogs, input.rangeDays, now)) {
      rows.push(
        [
          csvDate(b.logged_at),
          'blood_pressure',
          b.position ?? '',
          `${b.systolic_mmhg}/${b.diastolic_mmhg}`,
          'mmHg',
          b.pulse_bpm ? `${b.pulse_bpm} bpm` : '',
          [b.symptoms.join('; '), b.notes ?? ''].filter(Boolean).join(' - '),
        ].map(csvCell).join(',')
      );
    }
  }

  if (input.sections.weight) {
    for (const w of filterLogsByDays(input.weightLogs, input.rangeDays, now)) {
      rows.push(
        [csvDate(w.logged_at), 'weight', `W${w.pregnancy_week}`, formatWeight(w.weight_kg, input.weightUnit).split(' ')[0], input.weightUnit, '', w.notes ?? '']
          .map(csvCell)
          .join(',')
      );
    }
  }

  if (input.sections.kicks) {
    for (const k of filterLogsByDays(input.kickLogs, input.rangeDays, now)) {
      rows.push(
        [csvDate(k.logged_at), 'kick_session', k.baby_label || 'Baby', k.kick_count, 'kicks', `${Math.round(k.duration_seconds / 60)} min`, k.notes ?? '']
          .map(csvCell)
          .join(',')
      );
    }
  }

  if (input.sections.symptoms) {
    for (const s of filterLogsByDays(input.symptomLogs, input.rangeDays, now)) {
      rows.push(
        [csvDate(s.logged_at), 'symptom', s.symptom_name, s.severity, 'of 5', `W${s.pregnancy_week}`, s.notes ?? '']
          .map(csvCell)
          .join(',')
      );
    }
  }

  return rows.join('\n');
}

export function buildDoctorReportHtml(input: DoctorReportInput): string {
  const now = input.generatedAt ?? new Date();
  const stats = computeDoctorReportStats(input);
  const meals = mealNameMap(input.mealLogs);

  const glucoseSection = input.sections.glucose
    ? (() => {
        const rows = filterLogsByDays(input.glucoseLogs, input.rangeDays, now);
        const body = rows.length
          ? rows
              .map((g) => {
                const status = classifyGlucoseReading(Number(g.value_mgdl), g.measurement_context, input.glucoseTargets, input.glucoseUnit);
                const badge =
                  status === 'above_reference'
                    ? 'Above ref'
                    : status === 'below_reference'
                    ? 'Below ref'
                    : 'In ref';
                const meal = g.meal_log_id ? meals.get(g.meal_log_id) ?? '' : '';
                return `<tr>
                  <td>${escapeHtml(format(new Date(g.logged_at), 'MMM d, HH:mm'))}</td>
                  <td>${escapeHtml(getGlucoseContextLabel(g.measurement_context))}</td>
                  <td><strong>${escapeHtml(formatGlucose(Number(g.value_mgdl), input.glucoseUnit))}</strong></td>
                  <td>${escapeHtml(badge)}</td>
                  <td>${escapeHtml([meal, g.carbs_g != null ? `${g.carbs_g}g carbs` : ''].filter(Boolean).join(' · ') || '—')}</td>
                </tr>`;
              })
              .join('')
          : '<tr><td colspan="5">No glucose readings logged in this period.</td></tr>';
        return `<section>
          <h2>Blood Glucose (${rows.length} readings · ${escapeHtml(input.glucoseUnit)})</h2>
          <p class="stats">
            Fasting avg: <strong>${stats.avgFastingMgdl !== null ? escapeHtml(formatGlucose(stats.avgFastingMgdl, input.glucoseUnit)) : '—'}</strong> ·
            1h post-meal avg: <strong>${stats.avgPost1hMgdl !== null ? escapeHtml(formatGlucose(stats.avgPost1hMgdl, input.glucoseUnit)) : '—'}</strong> ·
            2h post-meal avg: <strong>${stats.avgPost2hMgdl !== null ? escapeHtml(formatGlucose(stats.avgPost2hMgdl, input.glucoseUnit)) : '—'}</strong> ·
            Above ref: <strong>${stats.glucoseAboveRefCount}</strong>
          </p>
          <table><thead><tr><th>Date</th><th>Context</th><th>Reading</th><th>Status</th><th>Meal / Carbs</th></tr></thead><tbody>${body}</tbody></table>
        </section>`;
      })()
    : '';

  const bpSection = input.sections.bloodPressure
    ? (() => {
        const rows = filterLogsByDays(input.bloodPressureLogs, input.rangeDays, now);
        const body = rows.length
          ? rows
              .map(
                (b) => `<tr>
                  <td>${escapeHtml(format(new Date(b.logged_at), 'MMM d, HH:mm'))}</td>
                  <td><strong>${b.systolic_mmhg}/${b.diastolic_mmhg} mmHg</strong></td>
                  <td>${b.pulse_bpm ? `${b.pulse_bpm} bpm` : '—'}</td>
                  <td>${escapeHtml(b.position ?? '—')}</td>
                  <td>${escapeHtml(b.symptoms.length ? b.symptoms.join(', ') : 'None')}</td>
                </tr>`
              )
              .join('')
          : '<tr><td colspan="5">No blood pressure readings logged in this period.</td></tr>';
        return `<section>
          <h2>Blood Pressure (${rows.length} readings)</h2>
          <p class="stats">
            Average: <strong>${stats.avgSystolic !== null && stats.avgDiastolic !== null ? `${Math.round(stats.avgSystolic)}/${Math.round(stats.avgDiastolic)} mmHg` : '—'}</strong> ·
            Peak: <strong>${stats.peakBp ? `${stats.peakBp.systolic}/${stats.peakBp.diastolic} mmHg` : '—'}</strong> ·
            Flagged (≥140/90 or warning symptoms): <strong>${stats.bpFlaggedCount}</strong>
          </p>
          <table><thead><tr><th>Date</th><th>Reading</th><th>Pulse</th><th>Position</th><th>Symptoms</th></tr></thead><tbody>${body}</tbody></table>
        </section>`;
      })()
    : '';

  const weightSection = input.sections.weight
    ? (() => {
        const rows = filterLogsByDays(input.weightLogs, input.rangeDays, now);
        const body = rows.length
          ? rows
              .map(
                (w) => `<tr>
                  <td>${escapeHtml(format(new Date(w.logged_at), 'MMM d, yyyy'))}</td>
                  <td>Week ${w.pregnancy_week}</td>
                  <td><strong>${escapeHtml(formatWeight(w.weight_kg, input.weightUnit))}</strong></td>
                </tr>`
              )
              .join('')
          : '<tr><td colspan="3">No weight entries logged in this period.</td></tr>';
        const deltaLabel =
          stats.weightDeltaKg !== null
            ? `${stats.weightDeltaKg >= 0 ? '+' : ''}${formatWeight(stats.weightDeltaKg, input.weightUnit)}`
            : '—';
        return `<section>
          <h2>Weight (${rows.length} entries · Change: ${escapeHtml(deltaLabel)})</h2>
          <table><thead><tr><th>Date</th><th>Week</th><th>Weight</th></tr></thead><tbody>${body}</tbody></table>
        </section>`;
      })()
    : '';

  const kicksSection = input.sections.kicks
    ? (() => {
        const rows = filterLogsByDays(input.kickLogs, input.rangeDays, now);
        const summary = Object.entries(stats.kickCountByBaby)
          .map(([baby, info]) => `${escapeHtml(baby)}: <strong>${info.sessions} sessions (${info.totalKicks} kicks)</strong>`)
          .join(' · ');
        const body = rows.length
          ? rows
              .map(
                (k) => `<tr>
                  <td>${escapeHtml(format(new Date(k.logged_at), 'MMM d, HH:mm'))}</td>
                  <td>${escapeHtml(k.baby_label || 'Baby')}</td>
                  <td><strong>${k.kick_count}</strong></td>
                  <td>${Math.round(k.duration_seconds / 60)} min</td>
                </tr>`
              )
              .join('')
          : '<tr><td colspan="4">No kick sessions logged in this period.</td></tr>';
        return `<section>
          <h2>Fetal Movement / Kicks (${rows.length} entries)</h2>
          ${summary ? `<p class="stats">${summary}</p>` : ''}
          <table><thead><tr><th>Date</th><th>Baby</th><th>Kicks</th><th>Duration</th></tr></thead><tbody>${body}</tbody></table>
        </section>`;
      })()
    : '';

  const symptomSection = input.sections.symptoms
    ? (() => {
        const rows = filterLogsByDays(input.symptomLogs, input.rangeDays, now);
        const body = rows.length
          ? rows
              .map(
                (s) => `<tr>
                  <td>${escapeHtml(format(new Date(s.logged_at), 'MMM d, HH:mm'))}</td>
                  <td>${escapeHtml(s.symptom_name)}</td>
                  <td>${s.severity}/5</td>
                  <td>${escapeHtml(s.notes ?? '—')}</td>
                </tr>`
              )
              .join('')
          : '<tr><td colspan="4">No symptoms logged in this period.</td></tr>';
        return `<section>
          <h2>Symptoms (${rows.length} entries)</h2>
          <table><thead><tr><th>Date</th><th>Symptom</th><th>Severity</th><th>Notes</th></tr></thead><tbody>${body}</tbody></table>
        </section>`;
      })()
    : '';

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif; color: ${colors.textPrimary}; margin: 24px; font-size: 12px; line-height: 1.45; }
    h1 { font-size: 20px; margin: 0 0 4px; color: ${colors.primary}; }
    h2 { font-size: 14px; margin: 20px 0 6px; border-bottom: 1px solid ${colors.border}; padding-bottom: 4px; }
    .meta { background: ${colors.mainBackground}; border: 1px solid ${colors.border}; border-radius: 8px; padding: 12px; margin: 12px 0 18px; }
    .meta p { margin: 2px 0; }
    .stats { margin: 4px 0 8px; color: ${colors.textSecondary}; }
    table { width: 100%; border-collapse: collapse; margin-top: 4px; }
    th, td { border: 1px solid ${colors.border}; padding: 6px 8px; text-align: left; }
    th { background: ${colors.warmSurfaceSoft}; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: ${colors.textSecondary}; }
    footer { margin-top: 24px; padding-top: 10px; border-top: 1px solid ${colors.border}; font-size: 10px; color: ${colors.textMuted}; }
  </style>
</head>
<body>
  <h1>NurtureAI Appointment Summary</h1>
  <p style="margin:0;color:${colors.textMuted};">Generated ${escapeHtml(format(now, 'MMM d, yyyy · HH:mm'))} · Last ${input.rangeDays} days</p>
  <div class="meta">
    <p><strong>Name:</strong> ${escapeHtml(input.patientName)}</p>
    <p><strong>Gestational Age:</strong> Week ${escapeHtml(input.gestationalLabel)} · <strong>Due Date:</strong> ${escapeHtml(input.dueDateLabel)} (${escapeHtml(input.datingLabel)})</p>
    <p><strong>Babies:</strong> ${input.babyCount} (${escapeHtml(input.babyLabels.join(', '))})</p>
    ${input.healthConditions.length ? `<p><strong>Conditions Noted:</strong> ${escapeHtml(input.healthConditions.join(', '))}</p>` : ''}
    ${input.medicalNotes?.trim() ? `<p><strong>Allergies &amp; Medical Notes:</strong> ${escapeHtml(input.medicalNotes.trim())}</p>` : ''}
  </div>
  ${glucoseSection}
  ${bpSection}
  ${weightSection}
  ${kicksSection}
  ${symptomSection}
  <footer>${escapeHtml(DISCLAIMER)}</footer>
</body>
</html>`;
}
