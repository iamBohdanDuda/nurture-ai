import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '@/core/constants';
import { type HydrationLog, type KickLog, type MealLog, type SymptomLog } from '@/types/database';
import { getAllVitamins, useTrackingStore, type TrackingLogs } from './trackingStore';

const NOW = new Date(2026, 5, 10, 12, 0, 0);
const TODAY = '2026-06-10';

const symptomLog = (id: string): SymptomLog => ({
  id,
  user_id: 'user-1',
  symptom_name: 'Nausea',
  severity: 3,
  pregnancy_week: 12,
  notes: null,
  logged_at: NOW.toISOString(),
});

const mealLog = (id: string, calories = 400): MealLog => ({
  id,
  user_id: 'user-1',
  meal_name: 'Lunch',
  description: 'Soup',
  calories,
  protein_g: null,
  carbs_g: null,
  fat_g: null,
  photo_url: null,
  is_pregnancy_safe: true,
  safety_analysis: null,
  logged_at: NOW.toISOString(),
});

const kickLog = (id: string): KickLog => ({
  id,
  user_id: 'user-1',
  kick_count: 10,
  duration_seconds: 600,
  pregnancy_week: 12,
  baby_label: 'Baby',
  session_id: null,
  notes: null,
  logged_at: NOW.toISOString(),
});

const hydrationLog = (id: string, amountMl = 250): HydrationLog => ({
  id,
  user_id: 'user-1',
  amount_ml: amountMl,
  daily_target_ml: 2000,
  logged_at: NOW.toISOString(),
});

describe('trackingStore', () => {
  beforeEach(async () => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    useTrackingStore.setState(useTrackingStore.getInitialState(), true);
    useTrackingStore.setState({ lastResetDate: TODAY });
    await AsyncStorage.clear();
  });

  it('tracks the daily water, calorie and weight totals', () => {
    const store = useTrackingStore.getState();

    store.logCalories(400);
    store.logCalories(250);
    expect(useTrackingStore.getState().todayCalories).toBe(650);

    store.logWeight(62.5);
    store.logWeight(63);
    expect(useTrackingStore.getState().todayWeight).toBe(63);

    store.addWaterLog(hydrationLog('water-1'));
    store.addWaterLog(hydrationLog('water-1')); // the same saved row arriving twice counts once
    expect(useTrackingStore.getState().todayWater).toBe(250);
    expect(useTrackingStore.getState().hydrationLogs).toEqual([hydrationLog('water-1')]);
  });

  it('keeps logs newest first by reading time, so a backdated one is not "the latest"', () => {
    const store = useTrackingStore.getState();
    const backdated = { ...hydrationLog('water-2', 300), logged_at: new Date(2026, 5, 9, 9, 0).toISOString() };

    store.addWaterLog(hydrationLog('water-1'));
    store.addWaterLog(backdated);

    expect(useTrackingStore.getState().hydrationLogs.map((log) => log.id)).toEqual(['water-1', 'water-2']);
    expect(useTrackingStore.getState().todayWater).toBe(250);
  });

  it("starts from zero when the first entry of a new day is logged", () => {
    const store = useTrackingStore.getState();
    useTrackingStore.setState({ todayWater: 1500, todayCalories: 1800, vitaminsTaken: ['prenatal'] });
    const tomorrow = new Date(2026, 5, 11, 7, 0, 0);
    jest.setSystemTime(tomorrow);

    store.addWaterLog({ ...hydrationLog('water-9'), logged_at: tomorrow.toISOString() });

    expect(useTrackingStore.getState()).toMatchObject({
      todayWater: 250,
      todayCalories: 0,
      vitaminsTaken: [],
      lastResetDate: '2026-06-11',
    });
    // Opening Track afterwards must not wipe that entry.
    store.checkAndResetIfNewDay();
    expect(useTrackingStore.getState().todayWater).toBe(250);
  });

  it('rebuilds history and today from the saved server rows', () => {
    const yesterday = new Date(2026, 5, 9, 9, 0).toISOString();
    const logs: TrackingLogs = {
      hydration: [hydrationLog('w-2'), hydrationLog('w-1'), { ...hydrationLog('w-0'), logged_at: yesterday }],
      symptoms: [symptomLog('s-1')],
      meals: [mealLog('m-1', 420)],
      vitamins: [
        { id: 'v-1', user_id: 'user-1', vitamin_name: 'Iron Supplement', notes: null, logged_at: NOW.toISOString() },
        { id: 'v-0', user_id: 'user-1', vitamin_name: 'Folic Acid', notes: null, logged_at: yesterday },
      ],
      weight: [],
      kicks: [kickLog('k-1')],
      glucose: [],
      bloodPressure: [],
    };
    useTrackingStore.setState({ vitaminsTaken: ['prenatal'], kickLogs: [kickLog('stale')] });

    useTrackingStore.getState().hydrateLogs(logs);

    const state = useTrackingStore.getState();
    expect(state).toMatchObject({ todayWater: 500, todayCalories: 420, todayWeight: null, todaySymptoms: ['Nausea'] });
    expect(state.hydrationLogs).toHaveLength(3);
    expect(state.kickLogs.map((log) => log.id)).toEqual(['k-1']);
    expect(state.vitaminsTaken).toEqual(['prenatal', 'iron']);
  });

  it('toggles symptoms and vitamins on and off', () => {
    const store = useTrackingStore.getState();

    store.toggleSymptom('Nausea');
    expect(useTrackingStore.getState().todaySymptoms).toEqual(['Nausea']);
    store.toggleSymptom('Nausea');
    expect(useTrackingStore.getState().todaySymptoms).toEqual([]);

    store.toggleVitamin('prenatal');
    expect(useTrackingStore.getState().vitaminsTaken).toEqual(['prenatal']);
    store.toggleVitamin('prenatal');
    expect(useTrackingStore.getState().vitaminsTaken).toEqual([]);
  });

  it('adds trimmed custom vitamins and rejects blank names', () => {
    const store = useTrackingStore.getState();

    expect(store.addCustomVitamin('  Iron  ')).toBe(true);
    expect(useTrackingStore.getState().customVitamins).toHaveLength(1);
    expect(useTrackingStore.getState().customVitamins[0].name).toBe('Iron');
    expect(useTrackingStore.getState().customVitamins[0].id).toMatch(/^custom_/);

    expect(store.addCustomVitamin('   ')).toBe(false);
    expect(store.addCustomVitamin('')).toBe(false);
    expect(useTrackingStore.getState().customVitamins).toHaveLength(1);
  });

  it('caps custom vitamins at 15 entries', () => {
    const store = useTrackingStore.getState();

    for (let index = 0; index < 15; index += 1) {
      expect(store.addCustomVitamin(`Vitamin ${index}`)).toBe(true);
    }
    expect(useTrackingStore.getState().customVitamins).toHaveLength(15);
    expect(store.addCustomVitamin('One too many')).toBe(false);
    expect(useTrackingStore.getState().customVitamins).toHaveLength(15);
  });

  it('removes a custom vitamin together with its taken flag', () => {
    const store = useTrackingStore.getState();

    store.addCustomVitamin('Iron');
    const id = useTrackingStore.getState().customVitamins[0].id;
    store.toggleVitamin(id);
    expect(useTrackingStore.getState().vitaminsTaken).toEqual([id]);

    store.removeCustomVitamin(id);
    expect(useTrackingStore.getState().customVitamins).toEqual([]);
    expect(useTrackingStore.getState().vitaminsTaken).toEqual([]);
  });

  it('edits and removes both default and custom vitamins via getAllVitamins', () => {
    const store = useTrackingStore.getState();

    store.addCustomVitamin('Vitamin D');
    const customId = useTrackingStore.getState().customVitamins[0].id;
    store.toggleVitamin('prenatal');
    store.toggleVitamin(customId);

    expect(store.updateVitamin('prenatal', '  Prenatal Pro  ')).toBe(true);
    expect(store.updateVitamin(customId, '  Vitamin D3  ')).toBe(true);
    expect(store.updateVitamin('prenatal', '   ')).toBe(false);
    expect(store.updateVitamin('missing-id', 'Zinc')).toBe(false);

    expect(getAllVitamins(useTrackingStore.getState()).map((v) => v.name)).toContain('Prenatal Pro');
    expect(getAllVitamins(useTrackingStore.getState()).map((v) => v.name)).toContain('Vitamin D3');

    store.removeVitamin('prenatal');
    store.removeVitamin(customId);

    const remainingIds = getAllVitamins(useTrackingStore.getState()).map((v) => v.id);
    expect(remainingIds).not.toContain('prenatal');
    expect(remainingIds).not.toContain(customId);
    expect(useTrackingStore.getState().vitaminsTaken).toEqual([]);

    store.resetDaily();
    expect(getAllVitamins(useTrackingStore.getState()).map((v) => v.id)).not.toContain('prenatal');
  });

  it('keeps a symptom once when the same symptom is logged again', () => {
    const store = useTrackingStore.getState();

    store.addSymptomLog(symptomLog('sym-1'));
    store.addSymptomLog(symptomLog('sym-2'));

    expect(useTrackingStore.getState().symptomLogs.map((log) => log.id)).toEqual(['sym-2', 'sym-1']);
    expect(useTrackingStore.getState().todaySymptoms).toEqual(['Nausea']);
  });

  it('adds meal calories and prepends meal and kick logs', () => {
    const store = useTrackingStore.getState();

    store.addMealLog(mealLog('meal-1', 400));
    store.addMealLog(mealLog('meal-2', 250));
    store.addKickLog(kickLog('kick-1'));

    expect(useTrackingStore.getState().todayCalories).toBe(650);
    expect(useTrackingStore.getState().mealLogs.map((log) => log.id)).toEqual(['meal-2', 'meal-1']);
    expect(useTrackingStore.getState().kickLogs.map((log) => log.id)).toEqual(['kick-1']);
  });

  it('removes a meal log and only subtracts its calories when it was logged today', () => {
    const store = useTrackingStore.getState();
    const yesterdayLog = { ...mealLog('meal-old', 300), logged_at: '2026-06-09T12:00:00.000Z' };

    store.addMealLog(yesterdayLog);
    store.addMealLog(mealLog('meal-today', 400));
    expect(useTrackingStore.getState().todayCalories).toBe(700);

    store.removeMealLog('meal-today');
    expect(useTrackingStore.getState().mealLogs.map((log) => log.id)).toEqual(['meal-old']);
    expect(useTrackingStore.getState().todayCalories).toBe(300);
  });

  it('stores the preferred weight unit', () => {
    expect(useTrackingStore.getState().weightUnit).toBe('kg');

    useTrackingStore.getState().setWeightUnit('lbs');
    expect(useTrackingStore.getState().weightUnit).toBe('lbs');
  });

  it('caps the log history at 500 entries and keeps the newest', () => {
    const store = useTrackingStore.getState();

    for (let index = 1; index <= 501; index += 1) {
      store.addSymptomLog(symptomLog(`sym-${index}`));
    }

    const logs = useTrackingStore.getState().symptomLogs;
    expect(logs).toHaveLength(500);
    expect(logs[0].id).toBe('sym-501');
    expect(logs[499].id).toBe('sym-2');
    expect(logs.some((log) => log.id === 'sym-1')).toBe(false);
  });

  it('clears the daily totals and drops synthetic yesterday hydration logs on reset', () => {
    useTrackingStore.setState({
      todayCalories: 650,
      todayWater: 550,
      todayWeight: 63,
      todaySymptoms: ['Nausea'],
      vitaminsTaken: ['prenatal'],
      customVitamins: [{ id: 'custom_1', name: 'Iron' }],
      hydrationLogs: [hydrationLog('hyd-yesterday-1'), hydrationLog('hyd-real-1')],
      symptomLogs: [symptomLog('sym-1')],
      kickLogs: [kickLog('kick-1')],
    });

    useTrackingStore.getState().resetDaily();

    expect(useTrackingStore.getState()).toMatchObject({
      todayCalories: 0,
      todayWater: 0,
      todayWeight: null,
      todaySymptoms: [],
      vitaminsTaken: [],
      lastResetDate: TODAY,
    });
    expect(useTrackingStore.getState().hydrationLogs.map((log) => log.id)).toEqual(['hyd-real-1']);
    expect(useTrackingStore.getState().customVitamins).toHaveLength(1);
    expect(useTrackingStore.getState().symptomLogs).toHaveLength(1);
    expect(useTrackingStore.getState().kickLogs).toHaveLength(1);
  });

  it('resets on a new calendar day only', () => {
    useTrackingStore.setState({ todayCalories: 500, todayWater: 250, lastResetDate: TODAY });

    useTrackingStore.getState().checkAndResetIfNewDay();
    expect(useTrackingStore.getState().todayCalories).toBe(500);
    expect(useTrackingStore.getState().todayWater).toBe(250);
    expect(useTrackingStore.getState().lastResetDate).toBe(TODAY);

    jest.setSystemTime(new Date(2026, 5, 11, 8, 0, 0));
    useTrackingStore.getState().checkAndResetIfNewDay();

    expect(useTrackingStore.getState().todayCalories).toBe(0);
    expect(useTrackingStore.getState().todayWater).toBe(0);
    expect(useTrackingStore.getState().lastResetDate).toBe('2026-06-11');
  });

  it('drops synthetic yesterday hydration logs when the persisted state is rehydrated', async () => {
    await AsyncStorage.setItem(
      STORAGE_KEYS.TRACKING,
      JSON.stringify({
        state: {
          todayWater: 750,
          hydrationLogs: [hydrationLog('hyd-yesterday-2'), hydrationLog('hyd-real-2')],
        },
        version: 0,
      })
    );

    await useTrackingStore.persist.rehydrate();

    expect(useTrackingStore.getState().hydrationLogs.map((log) => log.id)).toEqual(['hyd-real-2']);
    expect(useTrackingStore.getState().todayWater).toBe(750);
  });

  it("does not show yesterday's totals after the app is opened on a new day", async () => {
    await AsyncStorage.setItem(
      STORAGE_KEYS.TRACKING,
      JSON.stringify({ state: { todayWater: 750, vitaminsTaken: ['prenatal'], lastResetDate: '2026-06-09' }, version: 0 })
    );

    await useTrackingStore.persist.rehydrate();

    expect(useTrackingStore.getState()).toMatchObject({ todayWater: 0, vitaminsTaken: [], lastResetDate: TODAY });
  });

  it('takes a removed glass off today, but a glass from yesterday only off the history', () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const store = useTrackingStore.getState();
    store.addWaterLog({ id: 'old', amount_ml: 500, logged_at: yesterday.toISOString() } as never);
    store.addWaterLog({ id: 'new', amount_ml: 250, logged_at: new Date().toISOString() } as never);
    expect(useTrackingStore.getState().todayWater).toBe(250);

    store.removeWaterLog('old');
    expect(useTrackingStore.getState().todayWater).toBe(250);
    store.removeWaterLog('new');
    store.removeWaterLog('new');
    expect(useTrackingStore.getState().todayWater).toBe(0);
    expect(useTrackingStore.getState().hydrationLogs).toEqual([]);
  });
});
