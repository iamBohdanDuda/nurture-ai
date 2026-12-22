import { supabase, invokeFunction } from '@/config/supabase';
import { trackingService } from './trackingService';
import { useAuthStore } from '@/stores/authStore';
import { useTrackingStore } from '@/stores/trackingStore';

jest.mock('@/config/supabase', () => ({
  supabase: { from: jest.fn(), rpc: jest.fn() },
  invokeFunction: jest.fn(),
}));

const from = supabase.from as jest.Mock;
const rpc = supabase.rpc as jest.Mock;
const invoke = invokeFunction as jest.Mock;

/** A thenable query chain so every builder call can be awaited like the real client. */
function table(result: { data?: unknown; error?: unknown }) {
  const chain: Record<string, unknown> = {};
  chain.then = (onFulfilled: unknown, onRejected: unknown) =>
    Promise.resolve(result).then(onFulfilled as never, onRejected as never);
  for (const method of ['select', 'eq', 'gte', 'order', 'limit', 'insert', 'delete', 'single']) {
    chain[method] = jest.fn(() => chain);
  }
  return chain;
}

const NOW = new Date(2026, 10, 29, 12, 0, 0);

describe('trackingService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    useTrackingStore.setState(useTrackingStore.getInitialState(), true);
    from.mockImplementation(() => table({ data: null, error: null }));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('inserts a symptom log with its severity, week and timestamp', async () => {
    const insert = table({ data: { id: 'symptom-1' }, error: null });
    from.mockImplementation(() => insert);

    const result = await trackingService.logSymptom('user-1', 'Nausea', 3, 21);

    expect(from).toHaveBeenCalledWith('symptom_logs');
    expect(insert.insert).toHaveBeenCalledWith({
      user_id: 'user-1',
      symptom_name: 'Nausea',
      severity: 3,
      pregnancy_week: 21,
      notes: null,
      logged_at: NOW.toISOString(),
    });
    expect(result).toEqual({ id: 'symptom-1' });
  });

  it('inserts a meal log with its macros and safety verdict', async () => {
    const insert = table({ data: { id: 'meal-1' }, error: null });
    from.mockImplementation(() => insert);

    await trackingService.logMeal(
      'user-1', 'Salad', 'Greens and salmon', 420,
      { protein: 30, carbs: 12, fat: 25 }, false, 'Raw fish risk'
    );

    expect(from).toHaveBeenCalledWith('meal_logs');
    expect(insert.insert).toHaveBeenCalledWith(expect.objectContaining({
      user_id: 'user-1',
      meal_name: 'Salad',
      calories: 420,
      protein_g: 30,
      carbs_g: 12,
      fat_g: 25,
      is_pregnancy_safe: false,
      safety_analysis: 'Raw fish risk',
    }));
  });

  it('inserts water, vitamin, weight and kick logs', async () => {
    const insert = table({ data: { id: 'row-1' }, error: null });
    from.mockImplementation(() => insert);

    await trackingService.logWater('user-1', 250);
    expect(from).toHaveBeenLastCalledWith('hydration_logs');

    await trackingService.logVitamin('user-1', 'Prenatal Multivitamin');
    expect(from).toHaveBeenLastCalledWith('vitamin_logs');

    await trackingService.logWeight('user-1', 68.5, 21);
    expect(from).toHaveBeenLastCalledWith('weight_logs');

    await trackingService.logKickSession('user-1', 10, 600, 21);
    expect(from).toHaveBeenLastCalledWith('kick_logs');
    expect(insert.insert).toHaveBeenLastCalledWith(expect.objectContaining({
      kick_count: 10,
      duration_seconds: 600,
      pregnancy_week: 21,
    }));
  });

  it('deletes a meal log scoped to its owner', async () => {
    const query = table({ data: null, error: null });
    from.mockImplementation(() => query);

    await trackingService.deleteMeal('user-1', 'meal-1');

    expect(from).toHaveBeenCalledWith('meal_logs');
    expect(query.delete).toHaveBeenCalled();
    expect(query.eq).toHaveBeenCalledWith('id', 'meal-1');
    expect(query.eq).toHaveBeenCalledWith('user_id', 'user-1');
  });

  it('throws instead of returning a fake row when the insert fails', async () => {
    from.mockImplementation(() => table({ data: null, error: { message: 'insert failed' } }));

    await expect(trackingService.logWater('user-1', 250)).rejects.toEqual({ message: 'insert failed' });
  });

  describe('getAggregatedAIContext', () => {
    beforeEach(() => {
      useAuthStore.setState({ user: { id: 'user-1', pregnancy_start_date: '2026-07-05' } as never });
    });

    it('groups the last seven days of hydration by local calendar day', async () => {
      from.mockImplementation((name: string) => {
        if (name === 'hydration_logs') {
          return table({
            data: [
              { id: 'h-1', amount_ml: 250, logged_at: NOW.toISOString() },
              { id: 'h-2', amount_ml: 300, logged_at: new Date(NOW.getTime() - 24 * 60 * 60 * 1000).toISOString() },
              { id: 'hyd-yesterday-1', amount_ml: 999, logged_at: NOW.toISOString() },
            ],
            error: null,
          });
        }
        return table({ data: [], error: null });
      });

      const context = await trackingService.getAggregatedAIContext('user-1');

      expect(context).toMatchObject({
        pregnancy_week: 21,
        pregnancy_day: 0,
        gestational_age: '21+0',
        trimester: 2,
        due_date: '2027-04-11',
        dating_source: 'lmp',
        ob_locked: false,
        days_past_due: 0,
        waiting_mode: false,
        hydration_by_date: {
          '2026-11-29': { total_ml: 250, entries_count: 1 },
          '2026-11-28': { total_ml: 300, entries_count: 1 },
        },
        today_hydration_ml: 250,
        yesterday_hydration_ml: 300,
      });
    });

    it('summarises the most recent weight and kick session', async () => {
      from.mockImplementation((name: string) => {
        if (name === 'weight_logs') {
          return table({ data: [{ weight_kg: 68.5, logged_at: NOW.toISOString() }], error: null });
        }
        if (name === 'kick_logs') {
          return table({ data: [{ kick_count: 10, duration_seconds: 660, logged_at: NOW.toISOString() }], error: null });
        }
        return table({ data: [], error: null });
      });

      const context = await trackingService.getAggregatedAIContext('user-1');

      expect(context).toMatchObject({
        latest_weight_kg: 68.5,
        latest_kick_session: { kicks: 10, duration_mins: 11, logged_at: NOW.toISOString() },
      });
    });

    it('falls back to the local counters when the queries fail', async () => {
      useTrackingStore.setState({ todayWater: 500, todayCalories: 650 });
      from.mockImplementation(() => { throw new Error('offline'); });

      const context = await trackingService.getAggregatedAIContext('user-1');

      expect(context).toMatchObject({ today_hydration_ml: 500, today_calories: 650 });
    });

    it('counts the local glasses when the hydration query returns nothing', async () => {
      useTrackingStore.setState({ todayWater: 500 });
      from.mockImplementation(() => table({ data: [], error: null }));

      const context = await trackingService.getAggregatedAIContext('user-1');

      expect(context).toMatchObject({
        hydration_by_date: { '2026-11-29': { total_ml: 500, entries_count: 2 } },
      });
    });
  });

  describe('extractMealNutrition', () => {
    it('returns the validated analysis from the edge function', async () => {
      invoke.mockResolvedValue({
        is_food: true,
        meal_name: 'Salad',
        calories: 420,
        description: 'Greens and salmon',
        macros: { protein: 30, carbs: 12, fat: 25 },
        is_pregnancy_safe: false,
        safety_analysis: 'Raw fish risk',
      });

      const result = await trackingService.extractMealNutrition('base64-image');

      expect(invoke).toHaveBeenCalledWith('meal-scanner', { image_base64: 'base64-image' });
      expect(result.meal_name).toBe('Salad');
    });

    it('rejects an analysis that does not match the schema', async () => {
      invoke.mockResolvedValue({ meal_name: 'Salad' });

      await expect(trackingService.extractMealNutrition('base64-image')).rejects.toThrow();
    });
  });

  describe('getWeeklyScans', () => {
    it('reads the server-side scan counter for this week', async () => {
      rpc.mockReturnValue({ maybeSingle: jest.fn(async () => ({ data: { messages: 2, scans: 3 }, error: null })) });

      await expect(trackingService.getWeeklyScans()).resolves.toBe(3);
      expect(rpc).toHaveBeenCalledWith('get_ai_usage');
    });

    it('returns zero before the first scan of the week', async () => {
      rpc.mockReturnValue({ maybeSingle: jest.fn(async () => ({ data: null, error: null })) });

      await expect(trackingService.getWeeklyScans()).resolves.toBe(0);
    });

    it('throws when the counter cannot be read', async () => {
      rpc.mockReturnValue({ maybeSingle: jest.fn(async () => ({ data: null, error: new Error('offline') })) });

      await expect(trackingService.getWeeklyScans()).rejects.toThrow('offline');
    });
  });
});
