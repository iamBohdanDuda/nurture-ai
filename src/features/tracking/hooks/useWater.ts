import { useState } from 'react';
import { Alert } from 'react-native';
import { isToday } from 'date-fns';
import { useAuthStore } from '@/stores/authStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { useNotificationPreferencesStore } from '@/stores/notificationPreferencesStore';
import { reminderService } from '@/features/notifications/services/reminderService';
import { trackingService } from '../services/trackingService';

export const WATER_GLASS_ML = 250;

/** Adding and undoing a glass of water, shared by Home and Track so both save it the same way. */
export function useWater() {
  const userId = useAuthStore((s) => s.user?.id);
  const { todayWater, hydrationLogs, addWaterLog, removeWaterLog } = useTrackingStore();
  const waterGoal = useNotificationPreferencesStore((s) => s.daily_water_goal_ml);
  const [isUndoing, setIsUndoing] = useState(false);

  // Newest first. A glass from yesterday is history, not an accidental tap.
  const lastGlass = hydrationLogs[0] && isToday(new Date(hydrationLogs[0].logged_at)) ? hydrationLogs[0] : null;

  const addGlass = async (): Promise<boolean> => {
    if (!userId) return false;
    try {
      addWaterLog(await trackingService.logWater(userId, WATER_GLASS_ML, waterGoal));
    } catch (err) {
      console.warn('Failed to save water log', err);
      Alert.alert('Not saved', 'Could not save this glass of water. Check your connection and try again.');
      return false;
    }
    reminderService
      .afterWaterLogged(userId, useTrackingStore.getState().todayWater, waterGoal)
      .catch((error) => console.warn('Failed to update hydration nudges', error));
    return true;
  };

  const undoLastGlass = async () => {
    if (!userId || !lastGlass || isUndoing) return;
    setIsUndoing(true);
    try {
      await trackingService.deleteWater(userId, lastGlass.id);
      removeWaterLog(lastGlass.id);
    } catch (err) {
      console.warn('Failed to delete water log', err);
      Alert.alert('Not removed', 'Could not remove this glass of water. Check your connection and try again.');
      return;
    } finally {
      setIsUndoing(false);
    }
    // The goal may no longer be met, so today's nudges have to come back.
    reminderService
      .syncNotificationsForUser(userId)
      .catch((error) => console.warn('Failed to update hydration nudges', error));
  };

  return { todayWater, waterGoal, addGlass, lastGlass, undoLastGlass, isUndoing };
}
