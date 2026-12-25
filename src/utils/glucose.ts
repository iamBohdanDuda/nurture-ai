import { DEFAULT_GLUCOSE_TARGETS_MGDL } from '@/core/constants';
import { type GlucoseContext, type GlucoseUnit, type Json } from '@/types/database';

const MGDL_PER_MMOL = 18.0182;

/** Targets outside this range are ignored on read, so they must be rejected on save. */
export const GLUCOSE_TARGET_RANGE_MGDL = { min: 40, max: 300 };

export interface GlucoseTargetsMgdl {
  fasting_max_mgdl: number;
  post_1h_max_mgdl: number;
  post_2h_max_mgdl: number;
  low_mgdl: number;
}

export type GlucoseClassification = 'below_reference' | 'within_reference' | 'above_reference';

export const GLUCOSE_CONTEXT_OPTIONS: ReadonlyArray<{
  value: GlucoseContext;
  label: string;
  shortLabel: string;
}> = [
  { value: 'fasting', label: 'Fasting', shortLabel: 'Fasting' },
  { value: 'pre_meal', label: 'Pre-meal', shortLabel: 'Pre-meal' },
  { value: 'post_1h', label: '1h post-meal', shortLabel: '1h post' },
  { value: 'post_2h', label: '2h post-meal', shortLabel: '2h post' },
  { value: 'bedtime', label: 'Bedtime', shortLabel: 'Bedtime' },
  { value: 'other', label: 'Other', shortLabel: 'Other' },
] as const;

export function getGlucoseContextLabel(context: GlucoseContext): string {
  return GLUCOSE_CONTEXT_OPTIONS.find((opt) => opt.value === context)?.label ?? context;
}

export function mgdlToMmol(mgdl: number): number {
  return Math.round((mgdl / MGDL_PER_MMOL) * 10) / 10;
}

export function mmolToMgdl(mmol: number): number {
  return Math.round(mmol * MGDL_PER_MMOL * 10) / 10;
}

export function toMgdl(value: number, unit: GlucoseUnit): number {
  return unit === 'mmol/L' ? mmolToMgdl(value) : Math.round(value * 10) / 10;
}

export function fromMgdl(mgdl: number, unit: GlucoseUnit): number {
  return unit === 'mmol/L' ? mgdlToMmol(mgdl) : Math.round(mgdl);
}

export function formatGlucose(mgdl: number, unit: GlucoseUnit): string {
  if (unit === 'mmol/L') {
    return `${mgdlToMmol(mgdl).toFixed(1)} mmol/L`;
  }
  return `${Math.round(mgdl)} mg/dL`;
}

export function resolveGlucoseTargets(raw?: Json | null): GlucoseTargetsMgdl {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_GLUCOSE_TARGETS_MGDL };
  }
  const obj = raw as Record<string, unknown>;
  const num = (key: keyof GlucoseTargetsMgdl) => {
    const v = Number(obj[key]);
    return v >= GLUCOSE_TARGET_RANGE_MGDL.min && v <= GLUCOSE_TARGET_RANGE_MGDL.max ? v : DEFAULT_GLUCOSE_TARGETS_MGDL[key];
  };
  return {
    fasting_max_mgdl: num('fasting_max_mgdl'),
    post_1h_max_mgdl: num('post_1h_max_mgdl'),
    post_2h_max_mgdl: num('post_2h_max_mgdl'),
    low_mgdl: num('low_mgdl'),
  };
}

export function getUpperReferenceForContext(
  context: GlucoseContext,
  targets: GlucoseTargetsMgdl
): number | null {
  if (context === 'fasting') return targets.fasting_max_mgdl;
  if (context === 'post_1h') return targets.post_1h_max_mgdl;
  if (context === 'post_2h') return targets.post_2h_max_mgdl;
  if (context === 'pre_meal' || context === 'bedtime') return targets.fasting_max_mgdl;
  return null;
}

/**
 * Classifies a glucose reading against general educational defaults or user-entered clinician targets.
 * Compares the rounded values the user sees: 5.3 mmol/L is stored as 95.5 mg/dL, so comparing raw mg/dL
 * would flag a reading exactly at the 95 mg/dL (5.3 mmol/L) limit.
 * Not a medical diagnosis or dosing decision.
 */
export function classifyGlucoseReading(
  mgdl: number,
  context: GlucoseContext,
  targets: GlucoseTargetsMgdl = DEFAULT_GLUCOSE_TARGETS_MGDL,
  unit: GlucoseUnit = 'mg/dL'
): GlucoseClassification {
  const shown = fromMgdl(mgdl, unit);
  if (shown < fromMgdl(targets.low_mgdl, unit)) return 'below_reference';
  const upper = getUpperReferenceForContext(context, targets);
  if (upper !== null && shown > fromMgdl(upper, unit)) return 'above_reference';
  return 'within_reference';
}
