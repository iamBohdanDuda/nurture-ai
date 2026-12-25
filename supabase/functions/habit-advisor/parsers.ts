// Pure reply parsing for habit-advisor (no Deno globals, so it runs under Deno or Node).

export const MAX_PROPOSALS = 3;
const CATEGORIES = ['hydration', 'medication', 'diet'] as const;
const PROPOSAL_TYPES = ['create_reminder', 'adjust_time', 'habit_tip'] as const;
const REMINDER_TYPES = ['medication', 'hydration', 'appointment'] as const;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const UUID_PATTERN = /^[0-9a-f-]{36}$/i;
const MAX_TEXT = 280;
const MAX_REMINDERS = 20;

export interface AdvisorProposal {
  category: (typeof CATEGORIES)[number];
  proposal_type: (typeof PROPOSAL_TYPES)[number];
  title: string;
  summary: string;
  suggested_payload: Record<string, unknown>;
}

export interface AdvisorReply {
  summary: string;
  proposals: AdvisorProposal[];
}

const oneLine = (value: unknown, max = MAX_TEXT): string =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';

function cleanPayload(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const input = raw as Record<string, unknown>;
  const payload: Record<string, unknown> = {};

  if (typeof input.reminder_id === 'string' && UUID_PATTERN.test(input.reminder_id)) {
    payload.reminder_id = input.reminder_id;
  }
  if (REMINDER_TYPES.includes(input.reminder_type as never)) {
    payload.reminder_type = input.reminder_type;
  }
  const title = oneLine(input.title, 80);
  if (title) payload.title = title;
  if (typeof input.time_of_day === 'string' && TIME_PATTERN.test(input.time_of_day)) {
    payload.time_of_day = input.time_of_day;
  }
  const interval = Number(input.interval_minutes);
  if (Number.isInteger(interval) && interval >= 15 && interval <= 720) {
    payload.interval_minutes = interval;
  }
  if (Array.isArray(input.days_of_week)) {
    const days = input.days_of_week
      .map(Number)
      .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6);
    if (days.length) payload.days_of_week = [...new Set(days)].sort();
  }
  const targetKey = oneLine(input.target_key, 60);
  if (targetKey) payload.target_key = targetKey;

  return payload;
}

/** The user's active reminders as sent by the app, cut to size. One without an id could never be moved, so it is left out. */
export function boundedReminders(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_REMINDERS).flatMap((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
    const reminder = item as Record<string, unknown>;
    if (typeof reminder.id !== 'string' || !UUID_PATTERN.test(reminder.id)) return [];
    return [{
      id: reminder.id,
      title: String(reminder.title ?? '').slice(0, 80),
      reminder_type: String(reminder.reminder_type ?? '').slice(0, 20),
      time_of_day: String(reminder.time_of_day ?? '').slice(0, 5),
      days_of_week: Array.isArray(reminder.days_of_week) ? reminder.days_of_week.slice(0, 7) : null,
      interval_minutes: Number(reminder.interval_minutes) || null,
    }];
  });
}

function asObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

/**
 * Tolerates code fences and surrounding prose; returns null when the model ignored the shape.
 * `reminderIds` are the user's active reminders: the only ones a suggestion may move.
 */
export function parseAdvisorReply(text: string, reminderIds: readonly string[]): AdvisorReply | null {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '');
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start < 0 || end <= start) return null;

  let decoded: unknown;
  try {
    decoded = JSON.parse(trimmed.slice(start, end + 1));
  } catch {
    return null;
  }
  const root = asObject(decoded);
  if (!root) return null;

  const summary = oneLine(root.summary, 600);
  if (!summary) return null;

  const proposals: AdvisorProposal[] = [];
  for (const raw of Array.isArray(root.proposals) ? root.proposals : []) {
    const item = asObject(raw);
    if (!item) continue;
    const category = CATEGORIES.includes(item.category as never) ? item.category : null;
    const proposalType = PROPOSAL_TYPES.includes(item.proposal_type as never) ? item.proposal_type : null;
    const title = oneLine(item.title, 80);
    const itemSummary = oneLine(item.summary);
    if (!category || !proposalType || !title || !itemSummary) continue;

    const payload = cleanPayload(item.suggested_payload);
    // A reminder suggestion without a time cannot be applied, so drop it rather than save a dead proposal.
    if (proposalType === 'create_reminder' && !payload.time_of_day) continue;
    // An adjust_time proposal must name an existing reminder and the new time; models invent ids.
    if (proposalType === 'adjust_time' && !(reminderIds.includes(payload.reminder_id as string) && payload.time_of_day)) continue;

    proposals.push({
      category: category as AdvisorProposal['category'],
      proposal_type: proposalType as AdvisorProposal['proposal_type'],
      title,
      summary: itemSummary,
      suggested_payload: payload,
    });
    if (proposals.length === MAX_PROPOSALS) break;
  }

  return { summary, proposals };
}
