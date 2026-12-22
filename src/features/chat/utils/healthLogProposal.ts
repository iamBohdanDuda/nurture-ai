import { type GlucoseContext, type HealthLogProposal, type Json } from '@/types/database';

export type GlucoseProposalPayload = {
  value_mgdl: number;
  context: GlucoseContext;
  logged_at?: string;
};

export type BloodPressureProposalPayload = {
  systolic_mmhg: number;
  diastolic_mmhg: number;
  pulse_bpm?: number;
  logged_at?: string;
};

export type ProposedLogInput = {
  kind: HealthLogProposal['kind'];
  payload: Json;
};

const GLUCOSE_CONTEXTS: readonly GlucoseContext[] = [
  'fasting',
  'pre_meal',
  'post_1h',
  'post_2h',
  'bedtime',
  'other',
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

function parseLoggedAt(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  const time = Date.parse(raw);
  return Number.isFinite(time) ? new Date(time).toISOString() : undefined;
}

/** Defensive parse of server-returned proposal rows; rejects malformed or out-of-range values. */
export function parseHealthLogProposal(
  proposal: Pick<HealthLogProposal, 'kind' | 'payload'>
): GlucoseProposalPayload | BloodPressureProposalPayload | null {
  if (!isRecord(proposal.payload)) return null;
  const loggedAt = parseLoggedAt(proposal.payload.logged_at);
  if (proposal.kind === 'glucose') {
    const value = Number(proposal.payload.value_mgdl);
    const context = proposal.payload.context;
    if (!Number.isFinite(value) || value < 20 || value > 600) return null;
    if (typeof context !== 'string' || !GLUCOSE_CONTEXTS.includes(context as GlucoseContext)) return null;
    return {
      value_mgdl: Math.round(value * 10) / 10,
      context: context as GlucoseContext,
      ...(loggedAt ? { logged_at: loggedAt } : {}),
    };
  }
  if (proposal.kind === 'blood_pressure') {
    const systolic = Number(proposal.payload.systolic_mmhg);
    const diastolic = Number(proposal.payload.diastolic_mmhg);
    const rawPulse = proposal.payload.pulse_bpm;
    const pulse = rawPulse === undefined || rawPulse === null ? null : Number(rawPulse);
    if (!Number.isInteger(systolic) || !Number.isInteger(diastolic)) return null;
    if (systolic < 50 || systolic > 280 || diastolic < 30 || diastolic > 180 || systolic <= diastolic) return null;
    if (pulse !== null && (!Number.isInteger(pulse) || pulse < 30 || pulse > 240)) return null;
    return {
      systolic_mmhg: systolic,
      diastolic_mmhg: diastolic,
      ...(pulse !== null ? { pulse_bpm: pulse } : {}),
      ...(loggedAt ? { logged_at: loggedAt } : {}),
    };
  }
  return null;
}

/** Validates the edge function's `proposed_logs` payload and keeps only clean entries. */
export function parseProposedLogs(input: unknown): ProposedLogInput[] {
  if (!Array.isArray(input)) return [];
  const result: ProposedLogInput[] = [];
  for (const item of input) {
    if (!isRecord(item)) continue;
    const kind = item.kind;
    if (kind !== 'glucose' && kind !== 'blood_pressure') continue;
    const payload = parseHealthLogProposal({ kind, payload: item.payload as Json });
    if (!payload) continue;
    result.push({ kind, payload: payload as unknown as Json });
  }
  return result.slice(0, 3);
}
