import {
  addDays,
  addWeeks,
  differenceInCalendarDays,
  format,
  isValid,
  parseISO,
  startOfDay,
} from 'date-fns';
import {
  DELIVERY_WINDOWS,
  MAX_ULTRASOUND_GA_DAYS,
  MIN_ULTRASOUND_GA_DAYS,
  PREGNANCY_MAX_TRACKED_WEEKS,
  PREGNANCY_MAX_WAITING_WEEKS,
  PREGNANCY_TOTAL_DAYS,
  PREGNANCY_TOTAL_WEEKS,
} from '@/core/constants';
import { type DatingSource, type MultiplesType, type PregnancyStatus } from '@/types/database';

export type PregnancyPhase = 'standard' | 'due_week' | 'waiting' | 'extended';

export interface ExpectedDeliveryWindow {
  startWeek: number;
  endWeek: number;
  label: string;
  startDate: Date | null;
  endDate: Date | null;
  note: string;
}

export interface PregnancyDatingInput {
  pregnancy_start_date?: string | Date | null;
  dating_source?: DatingSource | null;
  locked_due_date?: string | Date | null;
  ultrasound_date?: string | Date | null;
  ultrasound_ga_days?: number | null;
  ob_lock_enabled?: boolean | null;
  still_waiting_confirmed_at?: string | null;
  baby_count?: number | null;
  baby_labels?: string[] | null;
  multiples_type?: MultiplesType | null;
  pregnancy_status?: PregnancyStatus | null;
  size_display_mode?: 'clinical' | 'comparison' | null;
}

export interface GestationalAge {
  totalDays: number;
  week: number;
  day: number;
  label: string;
}

export interface PregnancyTimeline {
  effectiveStartDate: Date | null;
  dueDate: Date | null;
  week: number;
  day: number;
  totalDays: number;
  label: string;
  progress: number;
  daysRemaining: number;
  daysPastDue: number;
  daysToWindowStart: number;
  trimester: 1 | 2 | 3;
  phase: PregnancyPhase;
  isWaitingMode: boolean;
  datingSource: DatingSource;
  isObLocked: boolean;
  stillWaitingConfirmedAt: string | null;
  babyCount: 1 | 2 | 3;
  babyLabels: string[];
  isMultiple: boolean;
  multiplesType: MultiplesType | null;
  expectedDeliveryWindow: ExpectedDeliveryWindow;
  pregnancyStatus: PregnancyStatus;
  isPausedLoss: boolean;
  sizeDisplayMode: 'clinical' | 'comparison';
}

export function normalizeBabyCount(raw?: number | null): 1 | 2 | 3 {
  if (raw === 2) return 2;
  if (raw === 3) return 3;
  return 1;
}

export function defaultBabyLabels(babyCount: 1 | 2 | 3): string[] {
  if (babyCount === 2) return ['Baby A', 'Baby B'];
  if (babyCount === 3) return ['Baby A', 'Baby B', 'Baby C'];
  return ['Baby'];
}

export function resolveBabyLabels(babyCount: 1 | 2 | 3, labels?: string[] | null): string[] {
  const defaults = defaultBabyLabels(babyCount);
  if (!Array.isArray(labels) || labels.length === 0) return defaults;
  return defaults.map((fallback, index) => {
    const candidate = labels[index]?.trim();
    return candidate ? candidate.slice(0, 24) : fallback;
  });
}

export function getExpectedDeliveryWindow(
  babyCount: 1 | 2 | 3,
  effectiveStartDate: Date | null,
  multiplesType?: MultiplesType | null
): ExpectedDeliveryWindow {
  let minWeek: number = DELIVERY_WINDOWS.singleton.minWeek;
  let maxWeek: number = DELIVERY_WINDOWS.singleton.maxWeek;
  let label: string = DELIVERY_WINDOWS.singleton.label;
  let note = 'Full-term reference window. Confirm your individualized birth plan with your provider.';

  if (babyCount === 2) {
    if (multiplesType === 'dcda') {
      ({ minWeek, maxWeek, label } = DELIVERY_WINDOWS.twins.dcda);
      note = 'General planning window for DCDA twins (separate placentas). Confirm exact timing with your OB or MFM.';
    } else if (multiplesType === 'mcda') {
      ({ minWeek, maxWeek, label } = DELIVERY_WINDOWS.twins.mcda);
      note = 'General planning window for MCDA twins (shared placenta). Closer ultrasound monitoring is typically recommended.';
    } else if (multiplesType === 'mcma') {
      ({ minWeek, maxWeek, label } = DELIVERY_WINDOWS.twins.mcma);
      note = 'General planning window for MCMA twins. Specialized MFM guidance determines exact delivery timing.';
    } else {
      ({ minWeek, maxWeek, label } = DELIVERY_WINDOWS.twins.default);
      note = 'Twin pregnancies commonly deliver earlier than 40 weeks (often 36–37 weeks). Confirm your plan with your OB or MFM.';
    }
  } else if (babyCount === 3) {
    ({ minWeek, maxWeek, label } = DELIVERY_WINDOWS.triplets);
    note = 'Triplet pregnancies typically deliver around 32–34 weeks under close OB/MFM care.';
  }

  return {
    startWeek: minWeek,
    endWeek: maxWeek,
    label,
    startDate: effectiveStartDate ? addWeeks(effectiveStartDate, minWeek) : null,
    endDate: effectiveStartDate ? addWeeks(effectiveStartDate, maxWeek) : null,
    note,
  };
}

/**
 * Parses a date or ISO string into a local midnight Date.
 * Using parseISO avoids the UTC-midnight shift of `new Date('YYYY-MM-DD')` west of UTC.
 */
export function toLocalCalendarDate(input: string | Date | null | undefined): Date | null {
  if (!input) return null;
  const parsed = typeof input === 'string' ? parseISO(input) : input;
  if (!isValid(parsed)) return null;
  return startOfDay(parsed);
}

/**
 * Formats a calendar date as `YYYY-MM-DD` using local calendar fields.
 */
export function toISODateKey(date: Date | string | null | undefined): string | null {
  const local = toLocalCalendarDate(date);
  return local ? format(local, 'yyyy-MM-dd') : null;
}

/**
 * Formats gestational age in clinical W+D notation (e.g. `39+4`, `41+2`).
 */
export function formatGestationalAge(week: number, day: number): string {
  const safeWeek = Math.max(0, Math.floor(week));
  const safeDay = Math.max(0, Math.min(6, Math.floor(day)));
  return `${safeWeek}+${safeDay}`;
}

/**
 * Formats total gestational days as clinical W+D notation (e.g. `86` -> `12+2`).
 */
export function formatGaDays(totalGaDays: number): string {
  const clamped = Math.max(0, Math.floor(totalGaDays));
  return formatGestationalAge(Math.floor(clamped / 7), clamped % 7);
}

/**
 * Derives estimated due date from an ultrasound scan date and gestational age at scan.
 */
export function getDueDateFromUltrasound(
  scanDate: string | Date,
  gaWeeks: number,
  gaDays = 0
): Date | null {
  const scan = toLocalCalendarDate(scanDate);
  if (!scan) return null;
  const totalGaDays = Math.max(
    MIN_ULTRASOUND_GA_DAYS,
    Math.min(MAX_ULTRASOUND_GA_DAYS, Math.floor(gaWeeks) * 7 + Math.floor(gaDays))
  );
  return addDays(scan, PREGNANCY_TOTAL_DAYS - totalGaDays);
}

/**
 * Returns the authoritative due date honoring OB-Lock (doctor EDD > ultrasound > LMP).
 */
export function getEffectiveDueDate(input: PregnancyDatingInput): Date | null {
  const locked = toLocalCalendarDate(input.locked_due_date);
  if (input.ob_lock_enabled && locked) return locked;
  if (input.dating_source === 'doctor_edd' && locked) return locked;

  if (
    input.dating_source === 'ultrasound' &&
    input.ultrasound_date &&
    typeof input.ultrasound_ga_days === 'number' &&
    Number.isFinite(input.ultrasound_ga_days)
  ) {
    const scanDate = toLocalCalendarDate(input.ultrasound_date);
    if (scanDate) {
      const gaDays = Math.max(
        MIN_ULTRASOUND_GA_DAYS,
        Math.min(MAX_ULTRASOUND_GA_DAYS, Math.floor(input.ultrasound_ga_days))
      );
      return addDays(scanDate, PREGNANCY_TOTAL_DAYS - gaDays);
    }
  }

  const start = toLocalCalendarDate(input.pregnancy_start_date);
  if (!start) return null;
  return addWeeks(start, PREGNANCY_TOTAL_WEEKS);
}

/**
 * Returns the canonical Day 0 (280 days before the effective due date).
 */
export function getEffectiveStartDate(input: PregnancyDatingInput): Date | null {
  const due = getEffectiveDueDate(input);
  if (!due) return null;
  return addDays(due, -PREGNANCY_TOTAL_DAYS);
}

/**
 * Calculates clinical gestational age (completed weeks + days 0–6) using local calendar days.
 */
export function getGestationalAge(
  pregnancyStartDate: string | Date,
  referenceDate: Date = new Date(),
  maxWeek: number = PREGNANCY_MAX_TRACKED_WEEKS
): GestationalAge {
  const start = toLocalCalendarDate(pregnancyStartDate);
  if (!start) return { totalDays: 0, week: 0, day: 0, label: '0+0' };

  const today = startOfDay(referenceDate);
  const rawDays = differenceInCalendarDays(today, start);
  const maxDays = maxWeek * 7;
  const totalDays = Math.max(0, Math.min(rawDays, maxDays));
  const week = Math.floor(totalDays / 7);
  const day = totalDays % 7;

  return {
    totalDays,
    week,
    day,
    label: formatGestationalAge(week, day),
  };
}

/**
 * Classifies total gestational days into standard, due week, calm waiting (40+1..42+0), or extended (>42+0).
 */
export function getPregnancyPhase(totalDays: number, babyCount: 1 | 2 | 3 = 1): PregnancyPhase {
  if (babyCount === 2) {
    if (totalDays > 39 * 7) return 'extended';
    if (totalDays > 37 * 7) return 'waiting';
    if (totalDays >= 36 * 7) return 'due_week';
    return 'standard';
  }
  if (babyCount === 3) {
    if (totalDays > 36 * 7) return 'extended';
    if (totalDays > 34 * 7) return 'waiting';
    if (totalDays >= 32 * 7) return 'due_week';
    return 'standard';
  }
  if (totalDays > PREGNANCY_MAX_WAITING_WEEKS * 7) return 'extended';
  if (totalDays > PREGNANCY_TOTAL_DAYS) return 'waiting';
  if (totalDays >= 39 * 7) return 'due_week';
  return 'standard';
}

export function getCurrentWeek(
  pregnancyStartDate: string | Date,
  referenceDate: Date = new Date()
): number {
  return getGestationalAge(pregnancyStartDate, referenceDate).week;
}

export function getDueDate(pregnancyStartDate: string | Date): Date {
  const start = toLocalCalendarDate(pregnancyStartDate);
  if (!start) return new Date(Number.NaN);
  return addWeeks(start, PREGNANCY_TOTAL_WEEKS);
}

export function getStartFromDueDate(dueDate: Date): Date {
  const localDue = toLocalCalendarDate(dueDate);
  return addDays(localDue ?? dueDate, -PREGNANCY_TOTAL_DAYS);
}

export function getTrimester(week: number): 1 | 2 | 3 {
  if (week <= 12) return 1;
  if (week <= 27) return 2;
  return 3;
}

export function getProgress(week: number, targetWeeks: number = PREGNANCY_TOTAL_WEEKS): number {
  return Math.max(0, Math.min((week / Math.max(1, targetWeeks)) * 100, 100));
}

export function formatTrimesterLabel(trimester: 1 | 2 | 3): string {
  if (trimester === 1) return '1st Trimester';
  if (trimester === 2) return '2nd Trimester';
  return '3rd Trimester';
}

export function formatDate(date: Date | string, pattern = 'MMM d, yyyy'): string {
  const d = typeof date === 'string' ? parseISO(date) : date;
  if (!isValid(d)) return '';
  return format(d, pattern);
}

export function getDueDateWeekRange(
  pregnancyStartDateOrDue: string | Date,
  options?: { isDueDate?: boolean }
): string {
  const due = options?.isDueDate
    ? toLocalCalendarDate(pregnancyStartDateOrDue)
    : getDueDate(pregnancyStartDateOrDue);
  if (!due || !isValid(due)) return '';
  const dayOfWeek = due.getDay();
  const startOfWeek = addDays(due, -dayOfWeek);
  const endOfWeek = addDays(startOfWeek, 6);

  return `Week of ${format(startOfWeek, 'MMM d')} – ${format(endOfWeek, 'MMM d, yyyy')}`;
}

export function getDaysRemaining(
  pregnancyStartDate: string | Date,
  referenceDate: Date = new Date()
): number {
  const due = getDueDate(pregnancyStartDate);
  if (!isValid(due)) return 0;
  return Math.max(0, differenceInCalendarDays(startOfDay(due), startOfDay(referenceDate)));
}

export function getDaysPastDue(
  pregnancyStartDateOrDue: string | Date,
  referenceDate: Date = new Date(),
  options?: { isDueDate?: boolean }
): number {
  const due = options?.isDueDate
    ? toLocalCalendarDate(pregnancyStartDateOrDue)
    : getDueDate(pregnancyStartDateOrDue);
  if (!due || !isValid(due)) return 0;
  return Math.max(0, differenceInCalendarDays(startOfDay(referenceDate), startOfDay(due)));
}

/**
 * Single source of truth resolving dating method, OB-Lock, multiples window, loss status, and W+D age.
 */
export function resolvePregnancyTimeline(
  input: PregnancyDatingInput | null | undefined,
  referenceDate: Date = new Date()
): PregnancyTimeline {
  const babyCount = normalizeBabyCount(input?.baby_count);
  const babyLabels = resolveBabyLabels(babyCount, input?.baby_labels);
  const multiplesType = babyCount > 1 ? input?.multiples_type ?? null : null;
  const pregnancyStatus: PregnancyStatus = input?.pregnancy_status ?? 'active';
  const sizeDisplayMode = input?.size_display_mode === 'comparison' ? 'comparison' : 'clinical';

  const empty: PregnancyTimeline = {
    effectiveStartDate: null,
    dueDate: null,
    week: 0,
    day: 0,
    totalDays: 0,
    label: '0+0',
    progress: 0,
    daysRemaining: 0,
    daysPastDue: 0,
    daysToWindowStart: 0,
    trimester: 1,
    phase: 'standard',
    isWaitingMode: false,
    datingSource: 'lmp',
    isObLocked: false,
    stillWaitingConfirmedAt: null,
    babyCount,
    babyLabels,
    isMultiple: babyCount > 1,
    multiplesType,
    expectedDeliveryWindow: getExpectedDeliveryWindow(babyCount, null, multiplesType),
    pregnancyStatus,
    isPausedLoss: pregnancyStatus === 'paused_loss',
    sizeDisplayMode,
  };

  if (!input) return empty;
  const dueDate = getEffectiveDueDate(input);
  if (!dueDate) return empty;

  const effectiveStartDate = addDays(dueDate, -PREGNANCY_TOTAL_DAYS);
  const today = startOfDay(referenceDate);
  const rawTotalDays = differenceInCalendarDays(today, effectiveStartDate);
  const ga = getGestationalAge(effectiveStartDate, today);
  const expectedDeliveryWindow = getExpectedDeliveryWindow(babyCount, effectiveStartDate, multiplesType);
  const targetDays =
    babyCount > 1 && !input.ob_lock_enabled
      ? expectedDeliveryWindow.endWeek * 7
      : PREGNANCY_TOTAL_DAYS;
  const daysRemaining = Math.max(0, differenceInCalendarDays(dueDate, today));
  const daysPastDue = Math.max(0, differenceInCalendarDays(today, dueDate));
  const daysToWindowStart = expectedDeliveryWindow.startDate
    ? Math.max(0, differenceInCalendarDays(expectedDeliveryWindow.startDate, today))
    : daysRemaining;
  const phase = getPregnancyPhase(rawTotalDays, babyCount);
  const datingSource: DatingSource = input.dating_source ?? 'lmp';
  const isObLocked = Boolean(input.ob_lock_enabled || datingSource === 'doctor_edd');

  return {
    effectiveStartDate,
    dueDate,
    week: ga.week,
    day: ga.day,
    totalDays: ga.totalDays,
    label: ga.label,
    progress: Math.max(0, Math.min((ga.totalDays / targetDays) * 100, 100)),
    daysRemaining,
    daysPastDue,
    daysToWindowStart,
    trimester: getTrimester(ga.week),
    phase,
    isWaitingMode: pregnancyStatus === 'active' && (phase === 'waiting' || phase === 'extended'),
    datingSource,
    isObLocked,
    stillWaitingConfirmedAt: input.still_waiting_confirmed_at ?? null,
    babyCount,
    babyLabels,
    isMultiple: babyCount > 1,
    multiplesType,
    expectedDeliveryWindow,
    pregnancyStatus,
    isPausedLoss: pregnancyStatus === 'paused_loss',
    sizeDisplayMode,
  };
}

/**
 * Format timestamp for tracking history logs (e.g. kicks, meals, symptoms).
 */
export function formatLogTimestamp(dateInput?: string | Date | null): string {
  if (!dateInput) return '';
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (!isValid(d) || isNaN(d.getTime())) return '';

  const now = new Date();
  const isToday =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();

  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const isYesterday =
    d.getDate() === yesterday.getDate() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getFullYear() === yesterday.getFullYear();

  const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  if (isToday) {
    return timeStr;
  }
  if (isYesterday) {
    return `Yesterday, ${timeStr}`;
  }
  const isSameYear = d.getFullYear() === now.getFullYear();
  const dateStr = d.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    ...(isSameYear ? {} : { year: 'numeric' }),
  });
  return `${dateStr}, ${timeStr}`;
}
