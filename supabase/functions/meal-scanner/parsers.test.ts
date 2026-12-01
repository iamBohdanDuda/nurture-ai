import assert from 'node:assert/strict';
import { parseMealResponse } from './parsers.ts';

Deno.test('parseMealResponse parses the first text part as JSON', () => {
  const data = { candidates: [{ content: { parts: [{ text: '{"is_food":true,"calories":420}' }] } }] };
  assert.deepEqual(parseMealResponse(data), { is_food: true, calories: 420 });
});

Deno.test('parseMealResponse throws when there is no text', () => {
  assert.throws(() => parseMealResponse({ candidates: [{ content: { parts: [] } }] }), /No text returned from Gemini/);
  assert.throws(() => parseMealResponse({}), /No text returned from Gemini/);
});

Deno.test('parseMealResponse surfaces malformed JSON', () => {
  const data = { candidates: [{ content: { parts: [{ text: 'not json' }] } }] };
  assert.throws(() => parseMealResponse(data), SyntaxError);
});
