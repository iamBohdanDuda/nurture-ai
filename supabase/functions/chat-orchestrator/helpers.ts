// Pure helpers for chat-orchestrator (no Deno globals, so helpers.test.ts runs under Deno or Node).

export const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b';

export type ProviderCandidate = {
  provider: 'gemini' | 'groq';
  model: string;
};

/** Ordered automatic routing plan: Google Gemini first, with Groq as fallback if configured. */
export function buildProviderPlan(
  defaultGemini: string,
  configured: { gemini: boolean; groq: boolean }
): ProviderCandidate[] {
  const plan: ProviderCandidate[] = [];
  if (configured.gemini) {
    plan.push({ provider: 'gemini', model: defaultGemini });
  }
  if (configured.groq) {
    plan.push({ provider: 'groq', model: DEFAULT_GROQ_MODEL });
  }
  return plan;
}

export type ProposedHealthLog =
  | {
      kind: 'glucose';
      payload: { value_mgdl: number; context: string; logged_at?: string };
    }
  | {
      kind: 'blood_pressure';
      payload: { systolic_mmhg: number; diastolic_mmhg: number; pulse_bpm?: number; logged_at?: string };
    };

const GLUCOSE_CONTEXTS = ['fasting', 'pre_meal', 'post_1h', 'post_2h', 'bedtime', 'other'];
const LOGGED_AT_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})?)?$/;

/**
 * Validates a reading date/time from the user's text or scan and converts it to UTC ISO.
 * Date-only values are placed at local noon so they stay on the same calendar day in the user's timezone.
 */
export function normalizeLoggedAt(raw: unknown, offsetMin: number, now = new Date()): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const match = LOGGED_AT_PATTERN.exec(raw.trim());
  if (!match) return undefined;
  const [, y, mo, d, h, mi, s, ms, tz] = match;
  const year = Number(y);
  const month = Number(mo);
  const day = Number(d);
  const dateOnly = h === undefined;
  const hour = dateOnly ? 12 : Number(h);
  const minute = dateOnly ? 0 : Number(mi);
  const second = s === undefined ? 0 : Number(s);
  const millis = ms === undefined ? 0 : Number(ms.padEnd(3, '0'));
  if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) return undefined;
  const calendar = new Date(Date.UTC(year, month - 1, day));
  if (calendar.getUTCFullYear() !== year || calendar.getUTCMonth() !== month - 1 || calendar.getUTCDate() !== day) {
    return undefined;
  }

  let timestamp: number;
  if (tz) {
    timestamp = Date.parse(`${y}-${mo}-${d}T${h}:${mi}:${s ?? '00'}.${String(millis).padStart(3, '0')}${tz}`);
  } else {
    timestamp = Date.UTC(year, month - 1, day, hour, minute, second, millis) - offsetMin * 60_000;
  }
  if (!Number.isFinite(timestamp)) return undefined;
  if (timestamp < now.getTime() - 10 * 365 * 86_400_000) return undefined;
  if (dateOnly) {
    const dateStr = `${y}-${mo}-${d}`;
    const localToday = new Date(now.getTime() + offsetMin * 60_000).toISOString().slice(0, 10);
    if (dateStr > localToday) return undefined;
    if (timestamp > now.getTime()) timestamp = now.getTime();
  } else if (timestamp > now.getTime() + 60 * 60_000) {
    return undefined;
  }
  return new Date(timestamp).toISOString();
}

/**
 * Accepts only base64 JPEG, PNG or WebP bytes (checked by magic bytes, not the client's
 * declared type); returns the MIME type to hand to Gemini, or null when it is not an image.
 */
export function detectImageMime(base64: string): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (!base64 || base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return null;
  let head: string;
  try {
    head = atob(base64.slice(0, 24));
  } catch {
    return null;
  }
  const b = (i: number) => head.charCodeAt(i);
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return 'image/jpeg';
  if (
    b(0) === 0x89 &&
    b(1) === 0x50 &&
    b(2) === 0x4e &&
    b(3) === 0x47 &&
    b(4) === 0x0d &&
    b(5) === 0x0a &&
    b(6) === 0x1a &&
    b(7) === 0x0a
  ) {
    return 'image/png';
  }
  if (head.length >= 12 && head.slice(0, 4) === 'RIFF' && head.slice(8, 12) === 'WEBP') return 'image/webp';
  return null;
}

/** Validates an AI tool call into a confirmed-only health log proposal with plausible ranges. */
export function normalizeProposedLog(args: unknown, offsetMin = 0, now = new Date()): ProposedHealthLog | null {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return null;
  const record = args as Record<string, unknown>;
  const rawLoggedAt = record.logged_at;
  const hasLoggedAt = rawLoggedAt !== undefined && rawLoggedAt !== null && String(rawLoggedAt).trim() !== '';
  const loggedAt = hasLoggedAt ? normalizeLoggedAt(rawLoggedAt, offsetMin, now) : undefined;
  if (hasLoggedAt && !loggedAt) return null;

  if (record.kind === 'glucose') {
    const value = Number(record.value_mgdl);
    const context = String(record.context ?? 'other');
    if (!Number.isFinite(value) || value < 20 || value > 600 || !GLUCOSE_CONTEXTS.includes(context)) return null;
    return {
      kind: 'glucose',
      payload: {
        value_mgdl: Math.round(value * 10) / 10,
        context,
        ...(loggedAt ? { logged_at: loggedAt } : {}),
      },
    };
  }
  if (record.kind === 'blood_pressure') {
    const systolic = Number(record.systolic_mmhg);
    const diastolic = Number(record.diastolic_mmhg);
    const rawPulse = record.pulse_bpm;
    const pulse = rawPulse === undefined || rawPulse === null || rawPulse === '' ? null : Number(rawPulse);
    if (!Number.isInteger(systolic) || !Number.isInteger(diastolic)) return null;
    if (systolic < 50 || systolic > 280 || diastolic < 30 || diastolic > 180 || systolic <= diastolic) return null;
    if (pulse !== null && (!Number.isInteger(pulse) || pulse < 30 || pulse > 240)) return null;
    return {
      kind: 'blood_pressure',
      payload: {
        systolic_mmhg: systolic,
        diastolic_mmhg: diastolic,
        ...(pulse !== null ? { pulse_bpm: pulse } : {}),
        ...(loggedAt ? { logged_at: loggedAt } : {}),
      },
    };
  }
  return null;
}

export const MEMORY_SECTIONS = ['Profile', 'Medical & Safety', 'Preferences & Lifestyle', 'Ongoing Symptoms'];
const MEMORY_PLACEHOLDERS = ['', 'No history yet.', 'No notes recorded yet.'];

function factKey(line: string): string {
  return line
    .trim()
    .replace(/^[-*]\s+/, '')
    .replace(/\s+/g, ' ')
    .replace(/[.!?]+$/, '')
    .toLowerCase();
}

/** Removes repeated bullet facts within the same memory section. */
export function dedupeFacts(notes: string): string {
  if (MEMORY_PLACEHOLDERS.includes(notes.trim())) return notes.trim();

  const seen = new Set<string>();
  let section = '';
  return notes
    .split('\n')
    .filter((line) => {
      const heading = /^##\s+(.+)$/.exec(line.trim());
      if (heading) {
        section = heading[1].toLowerCase();
        return true;
      }

      if (!/^\s*[-*]\s+/.test(line)) return true;
      const key = `${section}\n${factKey(line)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join('\n');
}

const MAX_FACT_CHARS = 300;
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

export { fenceData } from '../_shared/fence.ts';

/**
 * Appends one bullet under `## section`, optionally dropping the first bullet that
 * contains `replaces`. Append-only by design: one bad model call can't wipe the notes.
 */
export function addFact(notes: string, section: string, rawFact: string, rawReplaces?: string): string {
  // One line, bounded: notes go into the system prompt, so a fact must not add headings or prompt sections.
  const fact = oneLine(rawFact).slice(0, MAX_FACT_CHARS);
  const replaces = rawReplaces === undefined ? undefined : oneLine(rawReplaces);
  const cleanedNotes = dedupeFacts(notes);
  const lines = MEMORY_PLACEHOLDERS.includes(cleanedNotes) ? [] : cleanedNotes.trim().split('\n');

  if (replaces?.trim()) {
    const i = lines.findIndex((l) => l.trim().startsWith('-') && l.includes(replaces.trim()));
    if (i >= 0) lines.splice(i, 1);
  }

  const header = `## ${section}`;
  let h = lines.findIndex((l) => l.trim().toLowerCase() === header.toLowerCase());
  if (h < 0) {
    if (lines.length) lines.push('');
    lines.push(header);
    h = lines.length - 1;
  }

  const normalizedFact = factKey(`- ${fact}`);
  const sectionEnd = lines.findIndex((line, i) => i > h && /^##\s+/.test(line.trim()));
  const existingFacts = lines.slice(h + 1, sectionEnd < 0 ? undefined : sectionEnd);
  if (existingFacts.some((line) => /^\s*[-*]\s+/.test(line) && factKey(line) === normalizedFact)) {
    return lines.join('\n');
  }

  let end = h + 1;
  while (end < lines.length && !lines[end].startsWith('## ')) end++;
  while (end > h + 1 && lines[end - 1].trim() === '') end--;
  lines.splice(end, 0, `- ${fact.trim()}`);
  return lines.join('\n');
}

// ponytail: keyword heuristic, so negations ("no bleeding") also trigger it. Over-warning
// is the safe failure here; swap for an LLM classifier if false positives annoy users.
const RED_FLAGS = [
  /bleed/,
  /blurr(y|ed) vision|vision (change|problem)|seeing (spots|stars|flashes)|(spots|stars|flashes) in (my|the) (vision|eyes?)/,
  /(severe|worst|really bad|very bad|terrible|intense|splitting|pounding) headache/,
  /(baby|babies|twins?|baby [abc]|she|he)('s| is| are| has| have)? (not|isn'?t|aren'?t|stopped|hasn'?t|haven'?t|barely|hardly)( been| really)? (mov|kick)/,
  /(not|can'?t|cannot|don'?t|didn'?t|haven'?t|stopped|barely|hardly)( really| been)? (feel|felt)(ing)?( (the|my|our|any|much|baby|babies|twins?|him|her|it|them|little|one|a|lot|of)){0,5} (mov|kick)/,
  /(less|fewer|reduced|no|decreased) (fetal |baby )?(movements?|kicks)|(moving|kicking) (a lot |much )?less/,
  /waters? (just )?(broke|gone|(has|have) (just )?(broken|gone))|leaking (fluid|water)|gush of fluid/,
  /fever|high temperature/,
  /severe (abdominal|stomach|belly|pelvic) pain|severe pain/,
  /chest pain|can'?t breathe|short(ness)? of breath|trouble breathing/,
  /faint(ed|ing)?|passed out|seizure/,
  /sudden swelling|swollen (face|hands)/,
  /upper[- ]right (pain|belly|abdomen)|severe high blood pressure/,
  /very low blood sugar|hypoglycemi|ketones/,
  /no heartbeat|miscarriage/,
  /suicid|kill myself|hurt myself|self[- ]harm|end my life|harm (my|the) baby|want to die|(don'?t|do not) want to (live|be alive)/,
];

/** "170/115" or "170 over 115". Same limits as BP_THRESHOLDS in src/core/constants.ts. */
function hasUrgentBloodPressure(text: string): boolean {
  return [...text.matchAll(/\b(\d{2,3})\s*(?:\/|over)\s*(\d{2,3})\b/g)].some(([, top, bottom]) => {
    const systolic = Number(top);
    const diastolic = Number(bottom);
    return systolic > diastolic && systolic <= 280 && diastolic >= 30 && (systolic >= 160 || diastolic >= 110);
  });
}

export function isUrgent(text: string): boolean {
  // iPhone keyboards type a curly apostrophe, which would miss "can't" and "isn't".
  const t = text.toLowerCase().replace(/[\u2018\u2019\u02bc]/g, "'").replace(/\s+/g, ' ');
  return hasUrgentBloodPressure(t) || RED_FLAGS.some((re) => re.test(t));
}

export const URGENT_NOTICE =
  '**What you describe can be a warning sign in pregnancy. Please contact your healthcare provider now, or call your local emergency number if it feels severe.**';

// ---------------------------------------------------------------------------
// Reply parsing — the model is asked for {"answer", "suggested_questions"}
// ---------------------------------------------------------------------------

export const MAX_QUESTIONS = 3;
const MAX_QUESTION_CHARS = 120;

export interface Reply {
  answer: string;
  suggestedQuestions: string[];
}

/** Accepts a parsed object only when it has a usable answer; questions are cleaned, never trusted. */
function asReply(value: unknown): Reply | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.answer !== 'string' || !record.answer.trim()) return null;
  const suggestedQuestions = Array.isArray(record.suggested_questions)
    ? record.suggested_questions
        .filter((q): q is string => typeof q === 'string')
        .map((q) => {
          const clean = q.trim();
          return clean.length > MAX_QUESTION_CHARS ? `${clean.slice(0, MAX_QUESTION_CHARS - 1)}…` : clean;
        })
        .filter(Boolean)
        .filter((q, i, all) => all.indexOf(q) === i)
        .slice(0, MAX_QUESTIONS)
    : [];
  return { answer: record.answer.trim(), suggestedQuestions };
}

/**
 * Turns the model's text into an answer + follow-up questions. Tolerates code fences and
 * prose around the JSON, and salvages a partial answer when the output was cut off.
 * The UI must never receive raw JSON, so anything unparseable is treated as plain text.
 */
export function parseReply(text: string): Reply {
  const raw = text.trim();
  const unfenced = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const firstBrace = raw.indexOf('{');
  const lastBrace = raw.lastIndexOf('}');

  const candidates = [raw, unfenced];
  if (firstBrace >= 0 && lastBrace > firstBrace) candidates.push(raw.slice(firstBrace, lastBrace + 1));
  for (const candidate of candidates) {
    try {
      let parsed: unknown = JSON.parse(candidate);
      if (typeof parsed === 'string') parsed = JSON.parse(parsed); // provider double-encoded the JSON
      const reply = asReply(parsed);
      if (reply) return reply;
    } catch {
      // try the next shape
    }
  }

  // Truncated JSON (hit max output tokens): keep the part of the answer that made it.
  if (firstBrace >= 0) {
    const partial = raw.slice(firstBrace);
    const match = /"answer"\s*:\s*"((?:[^"\\]|\\.)*)/.exec(partial);
    if (match) {
      let answer: string;
      try {
        answer = JSON.parse(`"${match[1]}"`);
      } catch {
        answer = match[1].replace(/\\(.)/g, '$1'); // lone trailing escape from the cut
      }
      answer = answer.trim();
      if (answer) {
        const closed = partial[match.index + match[0].length] === '"';
        return { answer: closed ? answer : `${answer}…`, suggestedQuestions: [] };
      }
    }
  }

  // A reply object we could not use is not an answer: fail the request instead of showing raw JSON.
  if (unfenced.startsWith('{') || /"answer"\s*:/.test(unfenced)) return { answer: '', suggestedQuestions: [] };

  return { answer: raw, suggestedQuestions: [] };
}

/** Meals typed in by hand are stored as safe but without an analysis. The model must not read that as "checked". */
export function markUncheckedMeals(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  return rows.map((row) =>
    'is_pregnancy_safe' in row && row.safety_analysis === null ? { ...row, is_pregnancy_safe: 'not checked' } : row
  );
}
