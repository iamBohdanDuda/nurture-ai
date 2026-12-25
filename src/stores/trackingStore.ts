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
  type VitaminLog,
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

/** One kick-counting session. Lives in the store so leaving the screen or the app doesn't lose it. */
export interface KickSession {
  id: string;
  startedAt: string;
  /** Set when the user taps Save, so a retry after a failed save keeps the measured time. */
  endedAt: string | null;
  counts: Record<string, number>;
}

/** Saved rows from the server, newest first. */
export interface TrackingLogs {
  hydration: HydrationLog[];
  symptoms: SymptomLog[];
  meals: MealLog[];
  vitamins: VitaminLog[];
  weight: WeightLog[];
  kicks: KickLog[];
  glucose: GlucoseLog[];
  bloodPressure: BloodPressureLog[];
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
  kickSession: KickSession | null;

  // Actions
  logCalories: (amount: number) => void;
  addWaterLog: (log: HydrationLog) => void;
  removeWaterLog: (id: string) => void;
  logWeight: (kg: number) => void;
  addWeightLog: (log: WeightLog) => void;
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
  addBloodPressureLog: (log: BloodPressureLog) => void;
  removeBloodPressureLog: (id: string) => void;
  setActivePostMealTimer: (timer: ActivePostMealTimer | null) => void;
  setKickSession: (session: KickSession | null) => void;
  hydrateLogs: (logs: TrackingLogs) => void;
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
const isToday = (log: { logged_at: string }) =>
  Boolean(log.logged_at) && format(new Date(log.logged_at), 'yyyy-MM-dd') === getToday();

// ponytail: on-device history is capped (the whole store is persisted and re-rendered);
// the server keeps everything. Load history from Supabase if older days must show here.
export const MAX_LOGS = 500;
/** Newest first by reading time: a backdated reading must not become "the latest". Re-adding a row replaces it. */
const insertLog = <T extends { id: string; logged_at: string }>(log: T, logs: T[]) =>
  [log, ...logs.filter((item) => item.id !== log.id)]
    .sort((a, b) => Date.parse(b.logged_at) - Date.parse(a.logged_at))
    .slice(0, MAX_LOGS);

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
      kickSession: null,

      // Every action that changes a daily total first rolls the day over. Otherwise the first entry of the
      // day is added to yesterday's total, then wiped by the next reset.
      logCalories: (amount) => {
        get().checkAndResetIfNewDay();
        set((state) => ({ todayCalories: state.todayCalories + amount }));
      },

      addWaterLog: (log) => {
        get().checkAndResetIfNewDay();
        set((state) => {
          const isNew = !state.hydrationLogs.some((item) => item.id === log.id);
          return {
            todayWater: state.todayWater + (isNew && isToday(log) ? log.amount_ml : 0),
            hydrationLogs: insertLog(log, state.hydrationLogs),
          };
        });
      },

      removeWaterLog: (id) => {
        get().checkAndResetIfNewDay();
        set((state) => {
          const log = state.hydrationLogs.find((item) => item.id === id);
          if (!log) return state;
          return {
            hydrationLogs: state.hydrationLogs.filter((item) => item.id !== id),
            todayWater: isToday(log) ? Math.max(0, state.todayWater - log.amount_ml) : state.todayWater,
          };
        });
      },

      logWeight: (kg) => {
        get().checkAndResetIfNewDay();
        set({ todayWeight: kg });
      },

      addWeightLog: (log) => {
        get().checkAndResetIfNewDay();
        set((state) => ({
          todayWeight: log.weight_kg,
          weightLogs: insertLog(log, state.weightLogs),
        }));
      },

      setWeightUnit: (weightUnit) => set({ weightUnit }),

      toggleSymptom: (symptom) => {
        get().checkAndResetIfNewDay();
        set((state) => ({
          todaySymptoms: state.todaySymptoms.includes(symptom)
            ? state.todaySymptoms.filter((s) => s !== symptom)
            : [...state.todaySymptoms, symptom],
        }));
      },

      toggleVitamin: (vitamin) => {
        get().checkAndResetIfNewDay();
        set((state) => ({
          vitaminsTaken: state.vitaminsTaken.includes(vitamin)
            ? state.vitaminsTaken.filter((v) => v !== vitamin)
            : [...state.vitaminsTaken, vitamin],
        }));
      },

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

      addSymptomLog: (log) => {
        get().checkAndResetIfNewDay();
        set((state) => ({
          symptomLogs: insertLog(log, state.symptomLogs),
          todaySymptoms: Array.from(new Set([log.symptom_name, ...state.todaySymptoms])),
        }));
      },

      addMealLog: (log) => {
        get().checkAndResetIfNewDay();
        set((state) => {
          const isNew = !state.mealLogs.some((item) => item.id === log.id);
          return {
            mealLogs: insertLog(log, state.mealLogs),
            todayCalories: state.todayCalories + (isNew ? log.calories : 0),
          };
        });
      },

      removeMealLog: (id) => {
        get().checkAndResetIfNewDay();
        set((state) => {
          const meal = state.mealLogs.find((log) => log.id === id);
          if (!meal) return state;
          return {
            mealLogs: state.mealLogs.filter((log) => log.id !== id),
            todayCalories: isToday(meal) ? Math.max(0, state.todayCalories - meal.calories) : state.todayCalories,
          };
        });
      },

      addKickLog: (log) =>
        set((state) => ({
          kickLogs: insertLog(log, state.kickLogs),
        })),

      addGlucoseLog: (log) =>
        set((state) => ({
          glucoseLogs: insertLog(log, state.glucoseLogs),
        })),

      removeGlucoseLog: (id) =>
        set((state) => ({
          glucoseLogs: state.glucoseLogs.filter((g) => g.id !== id),
        })),

      addBloodPressureLog: (log) =>
        set((state) => ({
          bloodPressureLogs: insertLog(log, state.bloodPressureLogs),
        })),

      removeBloodPressureLog: (id) =>
        set((state) => ({
          bloodPressureLogs: state.bloodPressureLogs.filter((b) => b.id !== id),
        })),

      setActivePostMealTimer: (activePostMealTimer) => set({ activePostMealTimer }),

      setKickSession: (kickSession) => set({ kickSession }),

      hydrateLogs: (logs) => {
        get().checkAndResetIfNewDay();
        set((state) => {
          const takenNames = new Set(logs.vitamins.filter(isToday).map((log) => log.vitamin_name));
          const takenIds = getAllVitamins(state).filter((v) => takenNames.has(v.name)).map((v) => v.id);
          return {
            hydrationLogs: logs.hydration,
            symptomLogs: logs.symptoms,
            mealLogs: logs.meals,
            weightLogs: logs.weight,
            kickLogs: logs.kicks,
            glucoseLogs: logs.glucose,
            bloodPressureLogs: logs.bloodPressure,
            todayWater: logs.hydration.filter(isToday).reduce((sum, log) => sum + log.amount_ml, 0),
            todayCalories: logs.meals.filter(isToday).reduce((sum, log) => sum + log.calories, 0),
            todayWeight: logs.weight.find(isToday)?.weight_kg ?? null,
            todaySymptoms: Array.from(new Set(logs.symptoms.filter(isToday).map((log) => log.symptom_name))),
            // Added to, never cleared: a pill renamed after ticking has no matching row, and un-ticking
            // it here would bring its reminder back.
            vitaminsTaken: Array.from(new Set([...state.vitaminsTaken, ...takenIds])),
          };
        });
      },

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
          kickSession: null,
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
          state.checkAndResetIfNewDay();
        }
      },
    }
  )
);
