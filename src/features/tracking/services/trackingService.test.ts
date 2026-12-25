import { supabase, invokeFunction } from '@/config/supabase';
import { trackingService } from './trackingService';
import { useAuthStore } from '@/stores/authStore';
import { useTrackingStore } from '@/stores/trackingStore';

jest.mock('@/config/supabase', () => ({
  supabase: { from: jest.fn(), rpc: jest.fn(), auth: { getSession: jest.fn() } },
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
  for (const method of ['select', 'eq', 'gte', 'lt', 'lte', 'order', 'limit', 'range', 'insert', 'upsert', 'update', 'delete', 'single', 'maybeSingle']) {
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

  it("deletes only today's records of an unticked vitamin", async () => {
    const query = table({ data: null, error: null });
    from.mockImplementation(() => query);

    await trackingService.deleteVitaminToday('user-1', 'Iron Supplement');

    expect(from).toHaveBeenCalledWith('vitamin_logs');
    expect(query.eq).toHaveBeenCalledWith('user_id', 'user-1');
    expect(query.eq).toHaveBeenCalledWith('vitamin_name', 'Iron Supplement');
    expect(query.gte).toHaveBeenCalledWith('logged_at', new Date(2026, 10, 29).toISOString());
  });

  describe('fetchLogs', () => {
    const rows = (count: number, prefix = 'h') =>
      Array.from({ length: count }, (_, index) => ({ id: `${prefix}-${index}`, amount_ml: 250, logged_at: NOW.toISOString() }));

    it('reads past the 1000 rows the server returns per request', async () => {
      const pages = [rows(1000), rows(40, 'older')];
      const hydration = table({ data: [], error: null });
      hydration.then = (ok: never, fail: never) =>
        Promise.resolve({ data: pages.shift() ?? [], error: null }).then(ok, fail);
      from.mockImplementation((name: string) => (name === 'hydration_logs' ? hydration : table({ data: [], error: null })));

      const logs = await trackingService.fetchLogs('user-1');

      expect(logs.hydration).toHaveLength(1040);
      expect((hydration.range as jest.Mock).mock.calls).toEqual([[0, 999], [1000, 1999]]);
    });

    it('fails as a whole when one table fails, instead of looking complete', async () => {
      from.mockImplementation((name: string) =>
        table(name === 'kick_logs' ? { data: null, error: new Error('offline') } : { data: [], error: null })
      );

      await expect(trackingService.fetchLogs('user-1')).rejects.toThrow('offline');
      await expect(trackingService.buildPregnancySnapshot('user-1')).rejects.toThrow('offline');
    });
  });

  describe('syncLogs', () => {
    const getSession = supabase.auth.getSession as jest.Mock;
    const saved = { id: 'h-1', amount_ml: 250, logged_at: NOW.toISOString() };

    beforeEach(() => {
      useAuthStore.setState({ user: { id: 'user-1' } as never });
      getSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } });
      from.mockImplementation((name: string) =>
        table({ data: name === 'hydration_logs' ? [saved] : [], error: null })
      );
    });

    it('fills an empty phone with the saved history', async () => {
      await trackingService.syncLogs('user-1');
      expect(useTrackingStore.getState().hydrationLogs).toEqual([saved]);
      expect(useTrackingStore.getState().todayWater).toBe(250);
    });

    it('leaves the device history alone when there is no session', async () => {
      getSession.mockResolvedValue({ data: { session: null } });
      useTrackingStore.setState({ hydrationLogs: [saved as never] });
      from.mockImplementation(() => table({ data: [], error: null }));

      await trackingService.syncLogs('user-1');
      expect(useTrackingStore.getState().hydrationLogs).toEqual([saved]);
    });

    it('does not write health data back after a sign-out', async () => {
      const pending = trackingService.syncLogs('user-1');
      useAuthStore.setState({ user: null });
      await pending;
      expect(useTrackingStore.getState().hydrationLogs).toEqual([]);
    });

    it('loads again when something was logged meanwhile', async () => {
      const late = { id: 'h-2', amount_ml: 250, logged_at: NOW.toISOString() };
      const answers = [[saved], [late, saved]];
      from.mockImplementation((name: string) =>
        table({ data: name === 'hydration_logs' ? answers.shift() : [], error: null })
      );
      const pending = trackingService.syncLogs('user-1');
      await Promise.resolve();
      await Promise.resolve();
      useTrackingStore.getState().addWaterLog(late as never);
      await pending;
      expect(useTrackingStore.getState().hydrationLogs.map((log) => log.id)).toEqual(['h-2', 'h-1']);
      expect(useTrackingStore.getState().todayWater).toBe(500);
    });
  });

  it('clears only the logs of the previous pregnancy', async () => {
    const query = table({ data: null, error: null });
    from.mockImplementation(() => query);

    await trackingService.deleteActivePregnancyLogs('user-1', NOW.toISOString());

    expect(from).toHaveBeenCalledTimes(8);
    expect(query.lte).toHaveBeenCalledTimes(8);
    expect(query.lte).toHaveBeenCalledWith('logged_at', NOW.toISOString());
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

    it('puts glucose and blood pressure first, because the server cuts long context', async () => {
      from.mockImplementation(() => table({ data: [], error: null }));
      const keys = Object.keys(await trackingService.getAggregatedAIContext('user-1'));
      const clinical = Math.max(keys.indexOf('recent_glucose_logs'), keys.indexOf('recent_blood_pressure_logs'));
      expect(clinical).toBeLessThan(keys.indexOf('hydration_by_date'));
      expect(clinical).toBeLessThan(keys.indexOf('recent_meals'));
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

  it('updates the same row when a reading with a known id is saved again', async () => {
    const query = table({ data: { id: 'proposal-1' }, error: null });
    from.mockImplementation(() => query);

    await trackingService.logGlucose('user-1', 98, 'fasting', 21, { id: 'proposal-1' });
    await trackingService.logBloodPressure('user-1', 120, 80, 21, { id: 'proposal-2' });
    expect(query.insert).not.toHaveBeenCalled();
    expect((query.upsert as jest.Mock).mock.calls.map(([row]) => row.id)).toEqual(['proposal-1', 'proposal-2']);

    await trackingService.logGlucose('user-1', 98, 'fasting', 21);
    expect(query.insert).toHaveBeenCalledWith(expect.not.objectContaining({ id: expect.anything() }));
  });

  describe('exportAccountData', () => {
    it('includes messages past the first 1000 and the reported replies', async () => {
      const pages = [Array.from({ length: 1000 }, (_, id) => ({ id })), [{ id: 1000 }]];
      const history = table({ data: [], error: null });
      history.then = (ok: never, fail: never) => Promise.resolve({ data: pages.shift() ?? [], error: null }).then(ok, fail);
      from.mockImplementation((name: string) =>
        name === 'chat_history' ? history : table({ data: name === 'ai_response_reports' ? [{ id: 'r-1' }] : [], error: null })
      );

      const data = await trackingService.exportAccountData('user-1');

      expect(data.chat_history).toHaveLength(1001);
      expect(data.ai_response_reports).toEqual([{ id: 'r-1' }]);
    });

    it.each(['users', 'reminders', 'blood_pressure_logs'])('fails instead of leaving out %s', async (broken) => {
      from.mockImplementation((name: string) =>
        table(name === broken ? { data: null, error: new Error('offline') } : { data: [], error: null })
      );
      await expect(trackingService.exportAccountData('user-1')).rejects.toThrow('offline');
    });
  });

  it('deletes only the given glass of the given user', async () => {
    const query = table({ data: null, error: null });
    from.mockImplementation(() => query);
    await trackingService.deleteWater('user-1', 'water-1');
    expect(from).toHaveBeenCalledWith('hydration_logs');
    expect(query.delete).toHaveBeenCalled();
    expect((query.eq as jest.Mock).mock.calls).toEqual([['id', 'water-1'], ['user_id', 'user-1']]);

    from.mockImplementation(() => table({ data: null, error: new Error('offline') }));
    await expect(trackingService.deleteWater('user-1', 'water-1')).rejects.toThrow('offline');
  });

  it('tells the AI that nobody checked a meal added by hand', async () => {
    useAuthStore.setState({ user: { id: 'user-1', pregnancy_start_date: '2026-06-01' } as never });
    const meals = [
      { meal_name: 'Porridge', is_pregnancy_safe: true, safety_analysis: null },
      { meal_name: 'Pasta', is_pregnancy_safe: true, safety_analysis: 'Fine.' },
    ];
    from.mockImplementation((name: string) => table({ data: name === 'meal_logs' ? meals : [], error: null }));

    const context = (await trackingService.getAggregatedAIContext('user-1')) as { recent_meals: { is_safe: unknown }[] };

    expect(context.recent_meals.map((meal) => meal.is_safe)).toEqual(['not checked', true]);
  });
});
