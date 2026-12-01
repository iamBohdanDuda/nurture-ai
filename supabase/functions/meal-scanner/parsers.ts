// Pure response parser — no Deno globals, so unit tests import it without starting the edge server.

export interface GeminiResponse {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
}

export function parseMealResponse(data: GeminiResponse): Record<string, unknown> {
  const rawText = data.candidates?.[0]?.content?.parts?.find((p) => p.text)?.text;
  if (!rawText) throw new Error('No text returned from Gemini');
  return JSON.parse(rawText) as Record<string, unknown>;
}
