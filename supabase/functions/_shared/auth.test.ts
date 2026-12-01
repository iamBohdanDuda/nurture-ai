import assert from 'node:assert/strict';
import { createCorsHeaders, sanitizeInput } from './auth.ts';

Deno.test('sanitizeInput strips the known injection delimiters, case-insensitively', () => {
  assert.equal(sanitizeInput('[SYSTEM]hello'), 'hello');
  assert.equal(sanitizeInput('[inst]hello'), 'hello');
  assert.equal(sanitizeInput('<|Im_Start|>hello<|im_end|>'), 'hello');
  assert.equal(sanitizeInput('<<SYS>>hello<</SYS>>'), 'hello');
});

Deno.test('sanitizeInput trims and leaves ordinary text intact', () => {
  assert.equal(sanitizeInput('  How many kicks today?  '), 'How many kicks today?');
  assert.equal(sanitizeInput('I feel [a bit] tired'), 'I feel [a bit] tired');
});

Deno.test('createCorsHeaders uses the first allowed origin', () => {
  assert.equal(createCorsHeaders([])['Access-Control-Allow-Origin'], '');
  assert.equal(createCorsHeaders(['https://a.test', 'https://b.test'])['Access-Control-Allow-Origin'], 'https://a.test');
  assert.equal(
    createCorsHeaders(['https://a.test'])['Access-Control-Allow-Headers'],
    'authorization, x-client-info, apikey, content-type'
  );
});

Deno.test('corsHeadersFor reflects allow-listed origins only', async () => {
  const previous = Deno.env.get('ALLOWED_ORIGINS');
  Deno.env.set('ALLOWED_ORIGINS', 'https://allowed.test,https://second.test');
  try {
    // cache-busted import: ALLOWED_ORIGINS is read once at module load
    const mod = await import('./auth.ts?case=allowed');

    const allowed = mod.corsHeadersFor(new Request('https://fn.test', { headers: { origin: 'https://allowed.test' } }));
    assert.equal(allowed['Access-Control-Allow-Origin'], 'https://allowed.test');
    assert.equal(allowed.Vary, 'Origin');

    const denied = mod.corsHeadersFor(new Request('https://fn.test', { headers: { origin: 'https://evil.test' } }));
    assert.equal(denied['Access-Control-Allow-Origin'], 'https://allowed.test');
    assert.equal(denied.Vary, 'Origin');

    const noOrigin = mod.corsHeadersFor(new Request('https://fn.test'));
    assert.equal(noOrigin['Access-Control-Allow-Origin'], 'https://allowed.test');
    assert.equal(noOrigin.Vary, undefined);
  } finally {
    if (previous === undefined) Deno.env.delete('ALLOWED_ORIGINS');
    else Deno.env.set('ALLOWED_ORIGINS', previous);
  }
});
