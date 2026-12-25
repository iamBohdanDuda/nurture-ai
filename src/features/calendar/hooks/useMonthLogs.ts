import { useQuery } from '@tanstack/react-query';
import { addMonths, format, startOfMonth } from 'date-fns';
import { queryKeys } from '@/services/api';
import { trackingService } from '@/features/tracking/services/trackingService';
import { useAuthStore } from '@/stores/authStore';

/** Everything logged in the local calendar month of `date`, from the server: the phone keeps only recent logs. */
export function useMonthLogs(date: Date) {
  const userId = useAuthStore((s) => s.user?.id);
  const from = startOfMonth(date);
  return useQuery({
    queryKey: queryKeys.monthLogs(userId ?? '', format(from, 'yyyy-MM')),
    queryFn: () =>
      trackingService.fetchLogs(userId!, { from: from.toISOString(), to: addMonths(from, 1).toISOString() }),
    enabled: Boolean(userId),
    staleTime: 0, // logs change on other screens
  });
}
