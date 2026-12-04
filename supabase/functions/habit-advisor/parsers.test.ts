import assert from 'node:assert/strict';
import { MAX_PROPOSALS, parseAdvisorReply } from './parsers.ts';

const valid = JSON.stringify({
  summary: 'Your hydration is steady and prenatal adherence improved.',
  proposals: [
    {
      category: 'hydration',
      proposal_type: 'create_reminder',
      title: 'Afternoon water nudge',
      summary: 'Afternoons are your lowest intake window.',
      suggested_payload: { reminder_type: 'hydration', time_of_day: '14:00', interval_minutes: 120 },
    },
    {
      category: 'medication',
      proposal_type: 'adjust_time',
      title: 'Move prenatal to breakfast',
      summary: 'You usually log it at 08:30.',
      suggested_payload: { reminder_id: '11111111-1111-4111-8111-111111111111', time_of_day: '08:30' },
    },
  ],
});

Deno.test('parseAdvisorReply accepts a valid JSON reply, with or without code fences', () => {
  const plain = parseAdvisorReply(valid);
  assert.equal(plain?.proposals.length, 2);
  assert.equal(plain?.proposals[0].suggested_payload.time_of_day, '14:00');

  const fenced = parseAdvisorReply('```json\n' + valid + '\n```');
  assert.deepEqual(fenced, plain);
});

Deno.test('parseAdvisorReply rejects text without a usable summary', () => {
  assert.equal(parseAdvisorReply('not json'), null);
  assert.equal(parseAdvisorReply('{"summary":"","proposals":[]}'), null);
  assert.equal(parseAdvisorReply('{"proposals":[]}'), null);
});

Deno.test('parseAdvisorReply drops unknown, malformed and untimed create_reminder proposals', () => {
  const reply = parseAdvisorReply(
    JSON.stringify({
      summary: 'A week of steady habits.',
      proposals: [
        { category: 'sleep', proposal_type: 'habit_tip', title: 'x', summary: 'y' },
        { category: 'diet', proposal_type: 'eat_more', title: 'x', summary: 'y' },
        { category: 'hydration', proposal_type: 'create_reminder', title: 'No time', summary: 'y' },
        { category: 'hydration', proposal_type: 'create_reminder', title: 'Bad time', summary: 'y', suggested_payload: { time_of_day: '25:99' } },
        { category: 'medication', proposal_type: 'adjust_time', title: 'No reminder', summary: 'y', suggested_payload: { time_of_day: '08:30' } },
      ],
    })
  );
  assert.equal(reply?.proposals.length, 0);
});

Deno.test('parseAdvisorReply caps proposals and sanitizes payload fields', () => {
  const proposals = Array.from({ length: 5 }, (_, index) => ({
    category: 'hydration',
    proposal_type: 'create_reminder',
    title: `Reminder ${index}`,
    summary: 'Because trends say so.',
    suggested_payload: {
      time_of_day: '09:00',
      interval_minutes: 5000,
      days_of_week: [1, 1, 9, 3],
      target_key: 'x'.repeat(200),
      reminder_type: 'hydration',
      extra: 'dropped',
    },
  }));
  const reply = parseAdvisorReply(JSON.stringify({ summary: 'Steady week.', proposals }));
  assert.equal(reply?.proposals.length, MAX_PROPOSALS);
  const payload = reply!.proposals[0].suggested_payload;
  assert.equal(payload.time_of_day, '09:00');
  assert.equal(payload.interval_minutes, undefined);
  assert.deepEqual(payload.days_of_week, [1, 3]);
  assert.equal(payload.target_key, 'x'.repeat(60));
  assert.equal(payload.extra, undefined);
});
