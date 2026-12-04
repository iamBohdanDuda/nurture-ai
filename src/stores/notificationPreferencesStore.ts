import { create } from 'zustand';
import { type NotificationPreferences } from '@/types/database';

export const DEFAULT_DAILY_WATER_GOAL_ML = 2000;
export const DEFAULT_DAILY_CALORIE_GOAL = 2200;

type Settings = Pick<
  NotificationPreferences,
  | 'notifications_enabled'
  | 'pills_enabled'
  | 'hydration_enabled'
  | 'quiet_hours_start'
  | 'quiet_hours_end'
  | 'daily_water_goal_ml'
  | 'daily_calorie_goal'
  | 'last_ai_review_at'
>;

const DEFAULTS: Settings = {
  notifications_enabled: false,
  pills_enabled: true,
  hydration_enabled: true,
  quiet_hours_start: '22:00',
  quiet_hours_end: '08:00',
  daily_water_goal_ml: DEFAULT_DAILY_WATER_GOAL_ML,
  daily_calorie_goal: DEFAULT_DAILY_CALORIE_GOAL,
  last_ai_review_at: null,
};

interface NotificationSettingsState extends Settings {
  setSettings: (settings: Partial<Settings>) => void;
  resetSettings: () => void;
}

/** App-wide view of the server preferences, so trackers can read the user's goals without a query. */
export const useNotificationPreferencesStore = create<NotificationSettingsState>()((set) => ({
  ...DEFAULTS,
  setSettings: (settings) => set(settings),
  resetSettings: () => set(DEFAULTS),
}));
