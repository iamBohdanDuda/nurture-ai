import { create } from 'zustand';
import { format } from 'date-fns';
import { persist, createJSONStorage } from 'zustand/middleware';
import { asyncStorage } from './middleware/asyncStorage';
import { STORAGE_KEYS, DEFAULT_VITAMINS } from '@/core/constants';
import {
  type SymptomLog,
  type MealLog,
  type KickLog,
  type HydrationLog,
  type WeightLog,
  type GlucoseLog,
  type BloodPressureLog,
} from '@/types/database';
import { type WeightUnit } from '@/utils/weight';

export interface VitaminItem {
  id: string;
  name: string;
}

export interface ActivePostMealTimer {
  mealLogId?: string;
  mealName?: string;
  targetMinutes: 60 | 120;
  startedAtIso: string;
  dueAtIso: string;
  notificationId?: string | null;
}

interface TrackingState {
  todayCalories: number;
  todayWater: number;
  todayWeight: number | null;
  weightUnit: WeightUnit;
  todaySymptoms: string[];
  vitaminsTaken: string[];
  customVitamins: VitaminItem[];
  hiddenDefaultVitamins: string[];
  renamedDefaultVitamins: Record<string, string>;
  lastResetDate: string;

  // Rich log history
  symptomLogs: SymptomLog[];
  mealLogs: MealLog[];
  kickLogs: KickLog[];
  hydrationLogs: HydrationLog[];
  weightLogs: WeightLog[];
  glucoseLogs: GlucoseLog[];
  bloodPressureLogs: BloodPressureLog[];
  activePostMealTimer: ActivePostMealTimer | null;

  // Actions
  logCalories: (amount: number) => void;
  logWater: (ml: number, timestampIso?: string, dailyTargetMl?: number) => void;
  logWeight: (kg: number) => void;
  addWeightLog: (log: WeightLog) => void;
  setWeightLogs: (logs: WeightLog[]) => void;
  setWeightUnit: (unit: WeightUnit) => void;
  toggleSymptom: (symptom: string) => void;
  toggleVitamin: (vitamin: string) => void;
  addCustomVitamin: (name: string) => boolean;
  updateVitamin: (id: string, name: string) => boolean;
  removeVitamin: (id: string) => void;
  removeCustomVitamin: (id: string) => void;
  addSymptomLog: (log: SymptomLog) => void;
  addMealLog: (log: MealLog) => void;
  removeMealLog: (id: string) => void;
  addKickLog: (log: KickLog) => void;
  addGlucoseLog: (log: GlucoseLog) => void;
  removeGlucoseLog: (id: string) => void;
  setGlucoseLogs: (logs: GlucoseLog[]) => void;
  addBloodPressureLog: (log: BloodPressureLog) => void;
  removeBloodPressureLog: (id: string) => void;
  setBloodPressureLogs: (logs: BloodPressureLog[]) => void;
  setActivePostMealTimer: (timer: ActivePostMealTimer | null) => void;
  clearActivePregnancyLogs: () => void;
  resetDaily: () => void;
  checkAndResetIfNewDay: () => void;
}

export function getAllVitamins(
  state: Pick<TrackingState, 'customVitamins' | 'hiddenDefaultVitamins' | 'renamedDefaultVitamins'>
): VitaminItem[] {
  const hidden = new Set(state.hiddenDefaultVitamins);
  const defaults = DEFAULT_VITAMINS.filter((vit) => !hidden.has(vit.id)).map((vit) => ({
    id: vit.id,
    name: state.renamedDefaultVitamins[vit.id] ?? vit.name,
  }));
  return [...defaults, ...state.customVitamins];
}

// Local calendar day, so daily totals reset at the user's midnight rather than UTC's
const getToday = () => format(new Date(), 'yyyy-MM-dd');

// ponytail: on-device history is capped (the whole store is persisted and re-rendered);
// the server keeps everything. Load history from Supabase if older days must show here.
const MAX_LOGS = 500;
const prepend = <T>(log: T, logs: T[]) => [log, ...logs].slice(0, MAX_LOGS);

export const useTrackingStore = create<TrackingState>()(
  persist(
    (set, get) => ({
      todayCalories: 0,
      todayWater: 0,
      todayWeight: null,
      weightUnit: 'kg',
      todaySymptoms: [],
      vitaminsTaken: [],
      customVitamins: [],
      hiddenDefaultVitamins: [],
      renamedDefaultVitamins: {},
      lastResetDate: getToday(),

      symptomLogs: [],
      mealLogs: [],
      kickLogs: [],
      hydrationLogs: [],
      weightLogs: [],
      glucoseLogs: [],
      bloodPressureLogs: [],
      activePostMealTimer: null,

      logCalories: (amount) =>
        set((state) => ({ todayCalories: state.todayCalories + amount })),

      logWater: (ml, timestampIso, dailyTargetMl = 2000) => {
        const loggedAt = timestampIso || new Date().toISOString();
        const newLog: HydrationLog = {
          id: `hyd-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          user_id: 'current-user',
          amount_ml: ml,
          daily_target_ml: dailyTargetMl,
          logged_at: loggedAt,
        };
        set((state) => ({
          todayWater: state.todayWater + ml,
          hydrationLogs: prepend(newLog, state.hydrationLogs),
        }));
      },

      logWeight: (kg) => set({ todayWeight: kg }),

      addWeightLog: (log) =>
        set((state) => ({
          todayWeight: log.weight_kg,
          weightLogs: prepend(log, state.weightLogs.filter((w) => w.id !== log.id)),
        })),

      setWeightLogs: (logs) =>
        set({
          weightLogs: logs.slice(0, MAX_LOGS),
        }),

      setWeightUnit: (weightUnit) => set({ weightUnit }),

      toggleSymptom: (symptom) =>
        set((state) => ({
          todaySymptoms: state.todaySymptoms.includes(symptom)
            ? state.todaySymptoms.filter((s) => s !== symptom)
            : [...state.todaySymptoms, symptom],
        })),

      toggleVitamin: (vitamin) =>
        set((state) => ({
          vitaminsTaken: state.vitaminsTaken.includes(vitamin)
            ? state.vitaminsTaken.filter((v) => v !== vitamin)
            : [...state.vitaminsTaken, vitamin],
        })),

      addCustomVitamin: (name) => {
        const state = get();
        if (state.customVitamins.length >= 15) return false;
        const trimmed = name.trim();
        if (!trimmed) return false;
        const newVit = { id: `custom_${Date.now()}`, name: trimmed };
        set({ customVitamins: [...state.customVitamins, newVit] });
        return true;
      },

      updateVitamin: (id, name) => {
        const trimmed = name.trim();
        if (!trimmed) return false;
        const state = get();
        if (state.customVitamins.some((v) => v.id === id)) {
          set({
            customVitamins: state.customVitamins.map((v) =>
              v.id === id ? { ...v, name: trimmed } : v
            ),
          });
          return true;
        }
        if (DEFAULT_VITAMINS.some((v) => v.id === id)) {
          set({
            renamedDefaultVitamins: {
              ...state.renamedDefaultVitamins,
              [id]: trimmed,
            },
          });
          return true;
        }
        return false;
      },

      removeVitamin: (id) =>
        set((state) => {
          if (state.customVitamins.some((v) => v.id === id)) {
            return {
              customVitamins: state.customVitamins.filter((v) => v.id !== id),
              vitaminsTaken: state.vitaminsTaken.filter((v) => v !== id),
            };
          }
          if (DEFAULT_VITAMINS.some((v) => v.id === id)) {
            return {
              hiddenDefaultVitamins: state.hiddenDefaultVitamins.includes(id)
                ? state.hiddenDefaultVitamins
                : [...state.hiddenDefaultVitamins, id],
              vitaminsTaken: state.vitaminsTaken.filter((v) => v !== id),
            };
          }
          return state;
        }),

      removeCustomVitamin: (id) =>
        set((state) => ({
          customVitamins: state.customVitamins.filter((v) => v.id !== id),
          vitaminsTaken: state.vitaminsTaken.filter((v) => v !== id),
        })),

      addSymptomLog: (log) =>
        set((state) => ({
          symptomLogs: prepend(log, state.symptomLogs),
          todaySymptoms: Array.from(new Set([log.symptom_name, ...state.todaySymptoms])),
        })),

      addMealLog: (log) =>
        set((state) => ({
          mealLogs: prepend(log, state.mealLogs),
          todayCalories: state.todayCalories + log.calories,
        })),

      removeMealLog: (id) =>
        set((state) => {
          const meal = state.mealLogs.find((log) => log.id === id);
          if (!meal) return state;
          const loggedToday = Boolean(meal.logged_at) && format(new Date(meal.logged_at), 'yyyy-MM-dd') === getToday();
          return {
            mealLogs: state.mealLogs.filter((log) => log.id !== id),
            todayCalories: loggedToday ? Math.max(0, state.todayCalories - meal.calories) : state.todayCalories,
          };
        }),

      addKickLog: (log) =>
        set((state) => ({
          kickLogs: prepend(log, state.kickLogs),
        })),

      addGlucoseLog: (log) =>
        set((state) => ({
          glucoseLogs: prepend(log, state.glucoseLogs.filter((g) => g.id !== log.id)),
        })),

      removeGlucoseLog: (id) =>
        set((state) => ({
          glucoseLogs: state.glucoseLogs.filter((g) => g.id !== id),
        })),

      setGlucoseLogs: (logs) =>
        set({
          glucoseLogs: logs.slice(0, MAX_LOGS),
        }),

      addBloodPressureLog: (log) =>
        set((state) => ({
          bloodPressureLogs: prepend(log, state.bloodPressureLogs.filter((b) => b.id !== log.id)),
        })),

      removeBloodPressureLog: (id) =>
        set((state) => ({
          bloodPressureLogs: state.bloodPressureLogs.filter((b) => b.id !== id),
        })),

      setBloodPressureLogs: (logs) =>
        set({
          bloodPressureLogs: logs.slice(0, MAX_LOGS),
        }),

      setActivePostMealTimer: (activePostMealTimer) => set({ activePostMealTimer }),

      clearActivePregnancyLogs: () =>
        set({
          todayCalories: 0,
          todayWater: 0,
          todayWeight: null,
          todaySymptoms: [],
          vitaminsTaken: [],
          symptomLogs: [],
          mealLogs: [],
          kickLogs: [],
          hydrationLogs: [],
          weightLogs: [],
          glucoseLogs: [],
          bloodPressureLogs: [],
          activePostMealTimer: null,
          lastResetDate: getToday(),
        }),

      resetDaily: () => {
        const state = get();
        // Remove any synthetic yesterday logs from previous bug, keep authentic logs
        const cleanLogs = (state.hydrationLogs || []).filter((h) => !h.id.includes('yesterday'));

        set({
          todayCalories: 0,
          todayWater: 0,
          todayWeight: null,
          todaySymptoms: [],
          vitaminsTaken: [],
          hydrationLogs: cleanLogs,
          lastResetDate: getToday(),
        });
      },

      checkAndResetIfNewDay: () => {
        const today = getToday();
        if (get().lastResetDate !== today) {
          get().resetDaily();
        }
      },
    }),
    {
      name: STORAGE_KEYS.TRACKING,
      storage: createJSONStorage(() => asyncStorage),
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.hydrationLogs = (state.hydrationLogs || []).filter(
            (h) => !h.id.includes('yesterday')
          );
        }
      },
    }
  )
);
