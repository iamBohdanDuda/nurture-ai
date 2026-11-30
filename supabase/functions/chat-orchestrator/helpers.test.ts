import assert from 'node:assert/strict';
import { addFact, isUrgent, pickModel } from './helpers.ts';

Deno.test('pickModel only accepts configured providers and allow-listed models', () => {
  const configured = { groq: true, openai: false };
  assert.deepEqual(pickModel('gemini', 'gemini-2.5-pro', 'flash', configured), { provider: 'gemini', model: 'flash' });
  assert.deepEqual(pickModel('groq', 'llama-405b', 'flash', configured), { provider: 'groq', model: 'openai/gpt-oss-120b' });
  assert.deepEqual(pickModel('groq', 'openai/gpt-oss-120b', 'flash', configured), { provider: 'groq', model: 'openai/gpt-oss-120b' });
  assert.deepEqual(pickModel('openai', 'gpt-4o', 'flash', configured), { provider: 'gemini', model: 'flash' });
  assert.deepEqual(pickModel('evil', 'x', 'flash', configured), { provider: 'gemini', model: 'flash' });
});

Deno.test('addFact appends facts under their section', () => {
  let notes = addFact('No history yet.', 'Profile', 'Due date 2027-03-01');
  assert.equal(notes, '## Profile\n- Due date 2027-03-01');
  notes = addFact(notes, 'Medical & Safety', 'Allergic to penicillin');
  notes = addFact(notes, 'Profile', 'First pregnancy');
  assert.equal(notes, '## Profile\n- Due date 2027-03-01\n- First pregnancy\n\n## Medical & Safety\n- Allergic to penicillin');
});

Deno.test('addFact replaces a matching fact and keeps the rest', () => {
  let notes = addFact('No history yet.', 'Profile', 'Due date 2027-03-01');
  notes = addFact(notes, 'Medical & Safety', 'Allergic to penicillin');
  notes = addFact(notes, 'Profile', 'Due date 2027-03-08', 'Due date 2027-03-01');
  assert.ok(!notes.includes('2027-03-01') && notes.includes('2027-03-08') && notes.includes('penicillin'));
});

Deno.test('addFact treats empty notes and every placeholder as a blank slate', () => {
  assert.equal(addFact('', 'Profile', 'First pregnancy'), '## Profile\n- First pregnancy');
  assert.equal(addFact('No notes recorded yet.', 'Profile', 'First pregnancy'), '## Profile\n- First pregnancy');
});

Deno.test('addFact matches the section header case-insensitively', () => {
  assert.equal(addFact('## profile\n- First pregnancy', 'Profile', 'Second pregnancy'), '## profile\n- First pregnancy\n- Second pregnancy');
});

Deno.test('addFact keeps notes when the replaced fact is not found', () => {
  const notes = addFact('## Profile\n- Due date 2027-03-01', 'Profile', 'First pregnancy', 'Due date 2026-01-01');
  assert.equal(notes, '## Profile\n- Due date 2027-03-01\n- First pregnancy');
});

Deno.test('isUrgent flags warning signs', () => {
  assert.ok(isUrgent('I have some bleeding since this morning'));
  assert.ok(isUrgent("The baby isn't moving as much, fewer kicks today"));
  assert.ok(isUrgent('My water broke'));
  assert.ok(isUrgent('I have a severe headache and blurred vision'));
  assert.ok(isUrgent("I can't breathe and I have chest pain"));
  assert.ok(isUrgent('I have a high temperature'));
  assert.ok(isUrgent('Sometimes I feel like I would kill myself'));
});

Deno.test('isUrgent leaves ordinary questions alone', () => {
  assert.ok(!isUrgent('What fruit is good for the second trimester?'));
  assert.ok(!isUrgent('I feel a bit tired this morning'));
});
