import { useAuthStore } from '@/stores/authStore';
import { resolvePregnancyTimeline } from '@/utils/date';

/**
 * Hook for pregnancy timeline calculations.
 * Resolves OB-Lock / ultrasound dating, clinical W+D age, multiples window, loss pause status, and display mode.
 */
export function usePregnancyWeek() {
  const user = useAuthStore((s) => s.user);
  const timeline = resolvePregnancyTimeline(user);

  return {
    currentWeek: timeline.week,
    currentDay: timeline.day,
    gestationalLabel: timeline.label,
    totalDays: timeline.totalDays,
    dueDate: timeline.dueDate,
    effectiveStartDate: timeline.effectiveStartDate,
    progress: timeline.progress,
    daysRemaining: timeline.daysRemaining,
    daysPastDue: timeline.daysPastDue,
    daysToWindowStart: timeline.daysToWindowStart,
    trimester: timeline.trimester,
    phase: timeline.phase,
    isWaitingMode: timeline.isWaitingMode,
    datingSource: timeline.datingSource,
    isObLocked: timeline.isObLocked,
    stillWaitingConfirmedAt: timeline.stillWaitingConfirmedAt,
    babyCount: timeline.babyCount,
    babyLabels: timeline.babyLabels,
    isMultiple: timeline.isMultiple,
    multiplesType: timeline.multiplesType,
    expectedDeliveryWindow: timeline.expectedDeliveryWindow,
    pregnancyStatus: timeline.pregnancyStatus,
    isPausedLoss: timeline.isPausedLoss,
    sizeDisplayMode: timeline.sizeDisplayMode,
  };
}
