// Pure reply parsers — no Deno globals, so unit tests import them without starting the edge server.

export interface GeminiCandidate {
  finishReason?: string;
  content?: { parts?: Array<{ text?: string; thought?: boolean; functionCall?: unknown }> };
}

export function parseGeminiReply(candidate: GeminiCandidate | undefined): string {
  const parts = candidate?.content?.parts ?? [];
  const text = parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('').trim();
  if (!text) throw new Error(`Gemini returned no text (finishReason: ${candidate?.finishReason})`);
  return candidate?.finishReason === 'MAX_TOKENS' ? `${text}…` : text;
}

export interface OpenAIChoice {
  finish_reason?: string;
  message?: { content?: unknown };
}

export function parseOpenAIReply(choice: OpenAIChoice | undefined, provider: string): string {
  const text = String(choice?.message?.content ?? '').trim();
  if (!text) throw new Error(`${provider} returned no text`);
  return choice?.finish_reason === 'length' ? `${text}…` : text;
}
