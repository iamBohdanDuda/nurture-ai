import assert from 'node:assert/strict';
import { parseGeminiReply, parseOpenAIReply } from './parsers.ts';

Deno.test('parseGeminiReply joins the text parts', () => {
  const candidate = { content: { parts: [{ text: 'Hello ' }, { text: 'world' }] } };
  assert.equal(parseGeminiReply(candidate), 'Hello world');
});

Deno.test('parseGeminiReply ignores thought parts', () => {
  const candidate = { content: { parts: [{ text: 'internal reasoning', thought: true }, { text: 'answer' }] } };
  assert.equal(parseGeminiReply(candidate), 'answer');
});

Deno.test('parseGeminiReply throws when there is no text', () => {
  assert.throws(() => parseGeminiReply(undefined), /Gemini returned no text/);
  assert.throws(() => parseGeminiReply({ finishReason: 'SAFETY', content: { parts: [] } }), /Gemini returned no text \(finishReason: SAFETY\)/);
});

Deno.test('parseGeminiReply marks truncated replies', () => {
  const candidate = { finishReason: 'MAX_TOKENS', content: { parts: [{ text: 'partial answer' }] } };
  assert.equal(parseGeminiReply(candidate), 'partial answer…');
});

Deno.test('parseOpenAIReply trims the content', () => {
  assert.equal(parseOpenAIReply({ message: { content: '  hi there  ' } }, 'groq'), 'hi there');
});

Deno.test('parseOpenAIReply throws on empty content', () => {
  assert.throws(() => parseOpenAIReply(undefined, 'groq'), /groq returned no text/);
  assert.throws(() => parseOpenAIReply({ message: { content: '   ' } }, 'openai'), /openai returned no text/);
});

Deno.test('parseOpenAIReply marks truncated replies', () => {
  const choice = { finish_reason: 'length', message: { content: 'partial answer' } };
  assert.equal(parseOpenAIReply(choice, 'groq'), 'partial answer…');
});
