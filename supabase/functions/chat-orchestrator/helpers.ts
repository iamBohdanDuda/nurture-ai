// Pure helpers for chat-orchestrator (no Deno globals, so helpers.test.ts runs under Deno or Node).

const EXTRA_MODELS: Record<string, string[]> = {
  groq: ['openai/gpt-oss-120b'],
  openai: ['gpt-4o-mini'],
};

/** Clients pick from an allowlist only; anything else falls back to the default Gemini model. */
export function pickModel(
  provider: unknown,
  model: unknown,
  defaultGemini: string,
  configured: Record<string, boolean>
): { provider: string; model: string } {
  const allowed = typeof provider === 'string' && configured[provider] ? EXTRA_MODELS[provider] : undefined;
  if (!allowed) return { provider: 'gemini', model: defaultGemini };
  return { provider: provider as string, model: allowed.includes(model as string) ? (model as string) : allowed[0] };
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

const FENCE_TAGS = /<\s*\/?\s*(user_notes|health_context)\s*>/gi;

/** Wraps untrusted text in a tag the prompt calls data; strips our tags so the text can't close it early. */
export function fenceData(tag: 'user_notes' | 'health_context', text: string): string {
  return `<${tag}>\n${text.replace(FENCE_TAGS, '')}\n</${tag}>`;
}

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
  /blurr(y|ed) vision|vision (change|problem)|seeing (spots|stars|flashes)/,
  /severe headache|worst headache/,
  /(baby|she|he)('s| is)? (not|isn'?t|stopped|hasn'?t been) (moving|kicking)|(less|fewer|reduced|no|decreased) (fetal )?(movement|kicks)/,
  /water (broke|has broken)|leaking (fluid|water)|gush of fluid/,
  /fever|high temperature/,
  /severe (abdominal|stomach|belly|pelvic) pain|severe pain/,
  /chest pain|can'?t breathe|short(ness)? of breath|trouble breathing/,
  /faint(ed|ing)?|passed out|seizure/,
  /sudden swelling|swollen (face|hands)/,
  /suicid|kill myself|hurt myself|self[- ]harm|end my life|harm (my|the) baby/,
];

export function isUrgent(text: string): boolean {
  const t = text.toLowerCase();
  return RED_FLAGS.some((re) => re.test(t));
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
