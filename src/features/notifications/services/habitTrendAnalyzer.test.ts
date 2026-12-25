import {
  analyzeHabits,
  formatTimeOfDay,
  generateRuleBasedProposals,
  localDateKey,
  parseTimeOfDay,
} from './habitTrendAnalyzer';

const NOW = new Date('2026-12-02T12:00:00.000Z');

function daysAgo(days: number, hour = 10, minute = 0): string {
  const date = new Date(NOW.getTime() - days * 86_400_000);
  date.setUTCHours(hour, minute, 0, 0);
  return date.toISOString();
}

function hydration(entries: Array<[number, number, number?]>) {
  return entries.map(([days, ml, hour = 10]) => ({ logged_at: daysAgo(days, hour), amount_ml: ml }));
}

describe('habitTrendAnalyzer', () => {
  it('reads and writes 24-hour times', () => {
    expect(parseTimeOfDay('08:05')).toBe(485);
    expect(parseTimeOfDay('23:59')).toBe(1439);
    expect(parseTimeOfDay('24:00')).toBeNull();
    expect(parseTimeOfDay('nope')).toBeNull();
    expect(formatTimeOfDay(485)).toBe('08:05');
    expect(formatTimeOfDay(1440)).toBe('00:00');
  });

  it('uses the supplied offset to decide the local day', () => {
    expect(localDateKey('2026-12-01T23:30:00.000Z', 0)).toBe('2026-12-01');
    expect(localDateKey('2026-12-01T23:30:00.000Z', 120)).toBe('2026-12-02');
  });

  it('summarizes hydration by day, window and weekday', () => {
    const summary = analyzeHabits({
      now: NOW,
      days: 14,
      goalMl: 2000,
      hydration: hydration([
        [0, 1000, 9],
        [0, 500, 19],
        [1, 2000, 10],
        [2, 2000, 10],
        [3, 2000, 10],
      ]),
      vitamins: [],
      meals: [],
      reminders: [],
    });

    expect(summary.hydration.tracked_days).toBe(4);
    expect(summary.hydration.avg_ml).toBe(1875);
    expect(summary.hydration.goal_hit_rate).toBe(0.75);
    expect(summary.hydration.current_streak).toBe(3); // today is partial, so the streak counts back from yesterday
    expect(summary.hydration.weakest_window).toBe('afternoon');
    expect(summary.hydration.time_of_day).toEqual({ morning: 7000, afternoon: 0, evening: 500 });
    // Day 3 is Sunday: weekend average uses the whole Sunday, weekday average the other three days.
    expect(summary.hydration.weekend_avg_ml).toBe(2000);
    expect(summary.hydration.weekday_avg_ml).toBe(1833);
    expect(summary.needs_weekly_ai_review).toBe(false);
  });

  it('measures the trend against the week before and prefers a percentage change', () => {
    const declining = analyzeHabits({
      now: NOW,
      days: 14,
      goalMl: 2000,
      hydration: hydration([
        ...Array.from({ length: 7 }, (_, day) => [day, 1000] as [number, number]),
        ...Array.from({ length: 7 }, (_, index) => [index + 7, 2500] as [number, number]),
      ]),
      vitamins: [],
      meals: [],
      reminders: [],
    });
    expect(declining.hydration.trend).toBe('declining');
    expect(declining.hydration.current_streak).toBe(0);
  });

  it('counts consecutive goal days without penalizing an unfinished today', () => {
    const summary = analyzeHabits({
      now: NOW,
      days: 14,
      goalMl: 2000,
      hydration: hydration([
        [1, 2100],
        [2, 2000],
        [3, 2500],
      ]),
      vitamins: [],
      meals: [],
      reminders: [],
    });
    expect(summary.hydration.current_streak).toBe(3);
  });

  it('computes vitamin adherence and flags a reminder that fires far from the real logging time', () => {
    const summary = analyzeHabits({
      now: NOW,
      days: 14,
      hydration: [],
      vitamins: Array.from({ length: 14 }, (_, day) => ({
        logged_at: daysAgo(day, 10),
        vitamin_name: 'Prenatal Multivitamin',
      })),
      meals: [],
      reminders: [
        {
          id: 'reminder-1',
          title: 'Prenatal',
          reminder_type: 'medication',
          time_of_day: '08:00',
          target_key: 'prenatal',
          is_active: true,
        },
      ],
    });

    expect(summary.vitamins[0]).toMatchObject({
      name: 'Prenatal Multivitamin',
      adherence_rate: 1,
      missed_days: 0,
      median_time: '10:00',
    });
    expect(summary.vitamin_drift).toHaveLength(1);
    expect(summary.vitamin_drift[0]).toMatchObject({
      reminder_id: 'reminder-1',
      scheduled_time: '08:00',
      median_time: '10:00',
      drift_minutes: 120,
    });
  });

  it('ignores reminders that already match the logged time', () => {
    const summary = analyzeHabits({
      now: NOW,
      days: 14,
      hydration: [],
      vitamins: Array.from({ length: 5 }, (_, day) => ({
        logged_at: daysAgo(day, 8, 15),
        vitamin_name: 'Folic Acid',
      })),
      meals: [],
      reminders: [
        {
          id: 'reminder-1',
          title: 'Folic acid',
          reminder_type: 'medication',
          time_of_day: '08:00',
          target_key: 'folic_acid',
          is_active: true,
        },
      ],
    });
    expect(summary.vitamin_drift).toEqual([]);
  });

  it('summarizes diet and the Pro weekly review gate', () => {
    const recentReview = new Date(NOW.getTime() - 86_400_000).toISOString();
    const summary = analyzeHabits({
      now: NOW,
      days: 14,
      hydration: [],
      vitamins: [],
      meals: [
        { logged_at: daysAgo(0, 12), calories: 500, protein_g: 20, carbs_g: 40, fat_g: 10, is_pregnancy_safe: true, safety_analysis: 'Fine.' },
        { logged_at: daysAgo(0, 18), calories: 700, protein_g: 30, carbs_g: 60, fat_g: 20, is_pregnancy_safe: false, safety_analysis: 'Raw fish.' },
        { logged_at: daysAgo(1, 12), calories: 600, protein_g: 25, carbs_g: 50, fat_g: 15, is_pregnancy_safe: true, safety_analysis: null },
      ],
      reminders: [],
      isPro: true,
      lastAiReviewAt: recentReview,
    });
    expect(summary.diet).toMatchObject({
      tracked_days: 2,
      avg_meals_per_day: 1.5,
      avg_calories: 900,
      avg_protein_g: 38,
      unsafe_meal_count: 1,
      unchecked_meal_count: 1,
    });
    expect(summary.needs_weekly_ai_review).toBe(false);

    expect(analyzeHabits({
      now: NOW,
      days: 14,
      hydration: [],
      vitamins: [],
      meals: [],
      reminders: [],
      lastAiReviewAt: null,
      isPro: true,
    }).needs_weekly_ai_review).toBe(true);
    expect(analyzeHabits({
      now: NOW,
      days: 14,
      hydration: [],
      vitamins: [],
      meals: [],
      reminders: [],
      lastAiReviewAt: null,
      isPro: false,
    }).needs_weekly_ai_review).toBe(false);
  });

  it('turns weak hydration and vitamin drift into applicable proposals', () => {
    const summary = analyzeHabits({
      now: NOW,
      days: 14,
      goalMl: 2000,
      hydration: hydration([[0, 500, 9]]),
      vitamins: Array.from({ length: 14 }, (_, day) => ({
        logged_at: daysAgo(day, 10),
        vitamin_name: 'Prenatal Multivitamin',
      })),
      meals: [],
      reminders: [
        {
          id: 'reminder-1',
          title: 'Prenatal',
          reminder_type: 'medication',
          time_of_day: '08:00',
          target_key: 'prenatal',
          is_active: true,
        },
      ],
    });

    const proposals = generateRuleBasedProposals(summary);
    expect(proposals.map((proposal) => proposal.proposal_type)).toEqual(['create_reminder', 'adjust_time']);
    expect(proposals[0].suggested_payload).toMatchObject({
      reminder_type: 'hydration',
      time_of_day: '14:00',
      interval_minutes: 120,
    });
    expect(proposals[1].suggested_payload).toMatchObject({
      reminder_id: 'reminder-1',
      time_of_day: '10:00',
    });
  });

  it('proposes no hydration nudge once the goal is mostly met', () => {
    const summary = analyzeHabits({
      now: NOW,
      days: 14,
      goalMl: 2000,
      hydration: hydration(Array.from({ length: 7 }, (_, day) => [day, 2200] as [number, number])),
      vitamins: [],
      meals: [],
      reminders: [],
    });
    expect(generateRuleBasedProposals(summary)).toEqual([]);
  });

  it('reports improvement from a zero baseline and ranks vitamins by adherence', () => {
    const summary = analyzeHabits({
      now: NOW,
      days: 14,
      goalMl: 2000,
      hydration: hydration([[0, 1000, 9]]),
      vitamins: [
        { logged_at: daysAgo(0, 10), vitamin_name: 'Iron' },
        { logged_at: daysAgo(0, 10), vitamin_name: 'Prenatal' },
        { logged_at: daysAgo(1, 10), vitamin_name: 'Prenatal' },
      ],
      meals: [],
      reminders: [],
    });

    expect(summary.hydration.trend).toBe('improving');
    expect(summary.vitamins.map((vitamin) => vitamin.name)).toEqual(['Prenatal', 'Iron']);
  });
});
