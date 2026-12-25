// Deterministic 14–30 day habit aggregation. Pure TS (no Expo/React imports) so the
// edge functions can reuse it and the client never needs an LLM for baseline insights.

export type TimeWindow = 'morning' | 'afternoon' | 'evening';
export type TrendDirection = 'improving' | 'stable' | 'declining';

export interface HydrationLogEntry {
  logged_at: string;
  amount_ml: number;
}

export interface VitaminLogEntry {
  logged_at: string;
  vitamin_name: string;
}

export interface MealLogEntry {
  logged_at: string;
  calories: number;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  is_pregnancy_safe: boolean;
  /** Null when the user added the meal by hand: nobody checked it. */
  safety_analysis: string | null;
}

export interface ReminderEntry {
  id: string;
  title: string;
  reminder_type: string;
  time_of_day: string | null;
  target_key: string | null;
  is_active: boolean;
}

export interface VitaminTrend {
  name: string;
  adherence_rate: number;
  missed_days: number;
  median_time: string | null;
}

export interface VitaminDrift {
  vitamin_name: string;
  reminder_id: string;
  target_key: string | null;
  scheduled_time: string;
  median_time: string;
  drift_minutes: number;
}

export interface HabitTrendSummary {
  window_days: number;
  hydration: {
    tracked_days: number;
    avg_ml: number;
    goal_ml: number;
    goal_hit_rate: number;
    current_streak: number;
    trend: TrendDirection;
    time_of_day: Record<TimeWindow, number>;
    weakest_window: TimeWindow;
    weekday_avg_ml: number;
    weekend_avg_ml: number;
  };
  vitamins: VitaminTrend[];
  vitamin_drift: VitaminDrift[];
  diet: {
    tracked_days: number;
    avg_meals_per_day: number;
    avg_calories: number;
    avg_protein_g: number;
    avg_carbs_g: number;
    avg_fat_g: number;
    unsafe_meal_count: number;
    unchecked_meal_count: number;
  };
  needs_weekly_ai_review: boolean;
}

export interface ProposalDraft {
  category: 'hydration' | 'medication' | 'diet';
  proposal_type: 'create_reminder' | 'adjust_time' | 'habit_tip';
  title: string;
  summary: string;
  suggested_payload: Record<string, unknown>;
}

export interface AnalyzerInput {
  hydration: HydrationLogEntry[];
  vitamins: VitaminLogEntry[];
  meals: MealLogEntry[];
  reminders: ReminderEntry[];
  days?: number;
  goalMl?: number;
  now?: Date;
  /** Minutes east of UTC, e.g. +120 for UTC+2. */
  utcOffsetMinutes?: number;
  lastAiReviewAt?: string | null;
  isPro?: boolean;
}

const WINDOWS: TimeWindow[] = ['morning', 'afternoon', 'evening'];
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function shifted(date: Date, offsetMinutes: number): Date {
  return new Date(date.getTime() + offsetMinutes * 60_000);
}

export function localDateKey(iso: string | Date, offsetMinutes = 0): string {
  const date = typeof iso === 'string' ? new Date(iso) : iso;
  return shifted(date, offsetMinutes).toISOString().slice(0, 10);
}

function localMinutes(iso: string, offsetMinutes: number): number {
  const date = shifted(new Date(iso), offsetMinutes);
  return date.getUTCHours() * 60 + date.getUTCMinutes();
}

export function parseTimeOfDay(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function formatTimeOfDay(minutes: number): string {
  const normalized = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(normalized / 60)).padStart(2, '0')}:${String(normalized % 60).padStart(2, '0')}`;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Shortest distance between two times of day, in minutes (never more than 12h). */
function timeDistance(a: number, b: number): number {
  const diff = Math.abs(a - b) % 1440;
  return Math.min(diff, 1440 - diff);
}

function windowOf(minutes: number): TimeWindow {
  if (minutes < 12 * 60) return 'morning';
  if (minutes < 17 * 60) return 'afternoon';
  return 'evening';
}

function dateKeys(now: Date, days: number, offsetMinutes: number): string[] {
  return Array.from({ length: days }, (_, index) =>
    localDateKey(new Date(now.getTime() - index * 24 * 60 * 60 * 1000), offsetMinutes)
  );
}

function trendOf(current: number, previous: number): TrendDirection {
  if (previous <= 0) return current > 0 ? 'improving' : 'stable';
  if (current >= previous * 1.15) return 'improving';
  if (current <= previous * 0.85) return 'declining';
  return 'stable';
}

function hydrationWindow(entries: HydrationLogEntry[], keys: string[], offsetMinutes: number): number {
  return entries.reduce((total, entry) => {
    if (!keys.includes(localDateKey(entry.logged_at, offsetMinutes))) return total;
    return total + (Number(entry.amount_ml) || 0);
  }, 0);
}

function average(values: number[]): number {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
}

export function analyzeHabits(input: AnalyzerInput): HabitTrendSummary {
  const days = Math.min(30, Math.max(7, Math.round(input.days ?? 14)));
  const now = input.now ?? new Date();
  const offset = input.utcOffsetMinutes ?? 0;
  const goalMl = input.goalMl ?? 2000;
  const keys = dateKeys(now, days, offset);
  const last7 = keys.slice(0, 7);
  const prior7 = keys.slice(7, 14);

  const hydrationByDay = new Map<string, number>();
  const windowTotals: Record<TimeWindow, number> = { morning: 0, afternoon: 0, evening: 0 };

  for (const entry of input.hydration) {
    const key = localDateKey(entry.logged_at, offset);
    if (!keys.includes(key)) continue;
    const amount = Number(entry.amount_ml) || 0;
    hydrationByDay.set(key, (hydrationByDay.get(key) ?? 0) + amount);
    windowTotals[windowOf(localMinutes(entry.logged_at, offset))] += amount;
  }

  // Averages are per day, not per log, so logging twice a day doesn't skew the split.
  const weekdayTotals: number[] = [];
  const weekendTotals: number[] = [];
  for (const [key, total] of hydrationByDay) {
    const weekday = new Date(`${key}T00:00:00Z`).getUTCDay();
    if ([0, 6].includes(weekday)) weekendTotals.push(total);
    else weekdayTotals.push(total);
  }

  const trackedDays = hydrationByDay.size;
  const metDays = keys.filter((key) => (hydrationByDay.get(key) ?? 0) >= goalMl);
  const totalMl = Array.from(hydrationByDay.values()).reduce((a, b) => a + b, 0);
  const current7 = hydrationWindow(input.hydration, last7, offset) / 7;
  const prior7Avg = hydrationWindow(input.hydration, prior7, offset) / 7;

  let streak = 0;
  for (let index = 0; index < keys.length; index++) {
    const key = keys[index];
    if ((hydrationByDay.get(key) ?? 0) >= goalMl) streak++;
    else if (index === 0) continue; // today is not over yet, so it doesn't break the streak
    else break;
  }

  const weakestWindow = WINDOWS.reduce((weakest, window) =>
    windowTotals[window] < windowTotals[weakest] ? window : weakest
  , WINDOWS[0]);

  const byVitamin = new Map<string, number[]>();
  for (const entry of input.vitamins) {
    if (!keys.includes(localDateKey(entry.logged_at, offset))) continue;
    const name = entry.vitamin_name.trim();
    if (!name) continue;
    const times = byVitamin.get(name) ?? [];
    times.push(localMinutes(entry.logged_at, offset));
    byVitamin.set(name, times);
  }

  const vitamins: VitaminTrend[] = Array.from(byVitamin.entries())
    .map(([name, times]) => {
      const loggedDays = new Set(
        input.vitamins
          .filter((entry) => entry.vitamin_name.trim() === name)
          .map((entry) => localDateKey(entry.logged_at, offset))
          .filter((key) => keys.includes(key))
      ).size;
      const medianMinutes = median(times);
      return {
        name,
        adherence_rate: loggedDays / days,
        missed_days: Math.max(0, days - loggedDays),
        median_time: medianMinutes === null ? null : formatTimeOfDay(medianMinutes),
      };
    })
    .sort((a, b) => b.adherence_rate - a.adherence_rate);

  const vitaminDrift: VitaminDrift[] = [];
  for (const reminder of input.reminders.filter((item) => item.is_active && item.reminder_type === 'medication')) {
    const scheduled = parseTimeOfDay(reminder.time_of_day);
    if (scheduled === null) continue;
    const key = (reminder.target_key ?? reminder.title).toLowerCase().replace(/_/g, ' ');
    const match = Array.from(byVitamin.entries()).find(([name]) => {
      const vitamin = name.toLowerCase();
      return vitamin.includes(key) || key.includes(vitamin) || reminder.title.toLowerCase().includes(vitamin);
    });
    if (!match) continue;
    const medianMinutes = median(match[1]);
    if (medianMinutes === null) continue;
    const drift = Math.round(timeDistance(medianMinutes, scheduled));
    if (drift < 45) continue;
    vitaminDrift.push({
      vitamin_name: match[0],
      reminder_id: reminder.id,
      target_key: reminder.target_key,
      scheduled_time: formatTimeOfDay(scheduled),
      median_time: formatTimeOfDay(medianMinutes),
      drift_minutes: drift,
    });
  }

  const mealsByDay = new Map<string, MealLogEntry[]>();
  for (const meal of input.meals) {
    const key = localDateKey(meal.logged_at, offset);
    if (!keys.includes(key)) continue;
    mealsByDay.set(key, [...(mealsByDay.get(key) ?? []), meal]);
  }
  const mealDays = Array.from(mealsByDay.values());
  const trackedMealDays = mealDays.length;

  const lastAiReview = input.lastAiReviewAt ? Date.parse(input.lastAiReviewAt) : Number.NaN;
  const needsWeeklyAiReview =
    !!input.isPro && (!Number.isFinite(lastAiReview) || now.getTime() - lastAiReview >= WEEK_MS);

  return {
    window_days: days,
    hydration: {
      tracked_days: trackedDays,
      avg_ml: trackedDays ? Math.round(totalMl / trackedDays) : 0,
      goal_ml: goalMl,
      goal_hit_rate: trackedDays ? metDays.length / trackedDays : 0,
      current_streak: streak,
      trend: trendOf(current7, prior7Avg),
      time_of_day: {
        morning: Math.round(windowTotals.morning),
        afternoon: Math.round(windowTotals.afternoon),
        evening: Math.round(windowTotals.evening),
      },
      weakest_window: weakestWindow,
      weekday_avg_ml: Math.round(average(weekdayTotals)),
      weekend_avg_ml: Math.round(average(weekendTotals)),
    },
    vitamins,
    vitamin_drift: vitaminDrift,
    diet: {
      tracked_days: trackedMealDays,
      avg_meals_per_day: trackedMealDays ? Number(average(mealDays.map((day) => day.length)).toFixed(1)) : 0,
      avg_calories: trackedMealDays
        ? Math.round(average(mealDays.map((day) => day.reduce((sum, meal) => sum + (meal.calories || 0), 0))))
        : 0,
      avg_protein_g: trackedMealDays
        ? Math.round(average(mealDays.map((day) => day.reduce((sum, meal) => sum + (meal.protein_g ?? 0), 0))))
        : 0,
      avg_carbs_g: trackedMealDays
        ? Math.round(average(mealDays.map((day) => day.reduce((sum, meal) => sum + (meal.carbs_g ?? 0), 0))))
        : 0,
      avg_fat_g: trackedMealDays
        ? Math.round(average(mealDays.map((day) => day.reduce((sum, meal) => sum + (meal.fat_g ?? 0), 0))))
        : 0,
      unsafe_meal_count: input.meals.filter(
        (meal) => keys.includes(localDateKey(meal.logged_at, offset)) && !meal.is_pregnancy_safe
      ).length,
      unchecked_meal_count: mealDays.flat().filter((meal) => meal.safety_analysis === null).length,
    },
    needs_weekly_ai_review: needsWeeklyAiReview,
  };
}

const WINDOW_START: Record<TimeWindow, string> = {
  morning: '09:00',
  afternoon: '14:00',
  evening: '18:00',
};

/** Baseline suggestions every user gets for free; AI proposals are added on top for Pro. */
export function generateRuleBasedProposals(summary: HabitTrendSummary): ProposalDraft[] {
  const proposals: ProposalDraft[] = [];

  if (summary.hydration.tracked_days > 0 && summary.hydration.goal_hit_rate < 0.6) {
    const window = summary.hydration.weakest_window;
    const label = window === 'morning' ? 'morning' : window === 'afternoon' ? 'afternoon' : 'evening';
    proposals.push({
      category: 'hydration',
      proposal_type: 'create_reminder',
      title: `Add an ${label} hydration nudge`,
      summary:
        `You met your water goal on ${Math.round(summary.hydration.goal_hit_rate * 100)}% of tracked days, ` +
        `and ${label} intake is your lowest window. A nudge every 2 hours from ${WINDOW_START[window]} may help.`,
      suggested_payload: {
        reminder_type: 'hydration',
        title: 'Hydration nudge',
        time_of_day: WINDOW_START[window],
        interval_minutes: 120,
        target_key: 'hydration',
      },
    });
  }

  for (const drift of summary.vitamin_drift) {
    proposals.push({
      category: 'medication',
      proposal_type: 'adjust_time',
      title: `Move your ${drift.vitamin_name} reminder`,
      summary:
        `You usually log ${drift.vitamin_name} around ${drift.median_time}, ` +
        `about ${drift.drift_minutes} minutes from the reminder at ${drift.scheduled_time}.`,
      suggested_payload: {
        reminder_id: drift.reminder_id,
        reminder_type: 'medication',
        title: `${drift.vitamin_name} reminder`,
        time_of_day: drift.median_time,
        days_of_week: [0, 1, 2, 3, 4, 5, 6],
        target_key: drift.target_key,
      },
    });
  }

  return proposals;
}
