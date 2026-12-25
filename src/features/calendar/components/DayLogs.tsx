import React from 'react';
import { ActivityIndicator } from 'react-native';
import { useTheme } from '@shopify/restyle';
import { format } from 'date-fns';
import { Box, Text } from '@/theme/restyleComponents';
import { Button } from '@/components/ui/Button';
import { FeatureIcon } from '@/components/ui/FeatureIcon';
import { type FeatureId, FEATURES } from '@/theme/features';
import { type Theme } from '@/theme/theme';
import { useAuthStore } from '@/stores/authStore';
import { type TrackingLogs, useTrackingStore } from '@/stores/trackingStore';
import { type GlucoseUnit } from '@/types/database';
import { formatBloodPressure } from '@/utils/bloodPressure';
import { toISODateKey } from '@/utils/date';
import { formatGlucose, getGlucoseContextLabel } from '@/utils/glucose';
import { formatWeight, type WeightUnit } from '@/utils/weight';
import { useMonthLogs } from '../hooks/useMonthLogs';

interface DayEntry {
  key: string;
  feature: FeatureId;
  text: string;
  /** Missing for the day's water total, which has no single time. */
  loggedAt?: string;
}

/** What was logged on one local calendar day, tracker by tracker, oldest first. */
export function getDayEntries(
  logs: TrackingLogs,
  day: Date,
  units: { weight: WeightUnit; glucose: GlucoseUnit }
): DayEntry[] {
  const dayKey = toISODateKey(day);
  const list = <T extends { id: string; logged_at: string }>(feature: FeatureId, rows: T[], text: (row: T) => string) =>
    rows
      .filter((row) => toISODateKey(row.logged_at) === dayKey)
      .sort((a, b) => Date.parse(a.logged_at) - Date.parse(b.logged_at))
      .map((row): DayEntry => ({ key: row.id, feature, text: text(row), loggedAt: row.logged_at }));

  const waterMl = logs.hydration
    .filter((row) => toISODateKey(row.logged_at) === dayKey)
    .reduce((sum, row) => sum + row.amount_ml, 0);

  return [
    ...(waterMl > 0 ? [{ key: 'water', feature: 'water' as const, text: `${waterMl} ml` }] : []),
    ...list('vitamins', logs.vitamins, (row) => row.vitamin_name),
    ...list('nutrition', logs.meals, (row) => `${row.meal_name}, ${row.calories} kcal`),
    ...list('weight', logs.weight, (row) => formatWeight(row.weight_kg, units.weight)),
    ...list('kicks', logs.kicks, (row) => {
      const minutes = Math.max(1, Math.round(row.duration_seconds / 60));
      return `${row.baby_label || 'Baby'}: ${row.kick_count} kicks in ${minutes} min`;
    }),
    ...list('symptoms', logs.symptoms, (row) => `${row.symptom_name}, severity ${row.severity} of 5`),
    ...list(
      'glucose',
      logs.glucose,
      (row) => `${formatGlucose(row.value_mgdl, units.glucose)}, ${getGlucoseContextLabel(row.measurement_context)}`
    ),
    ...list('bp', logs.bloodPressure, (row) =>
      formatBloodPressure(row.systolic_mmhg, row.diastolic_mmhg, row.pulse_bpm)
    ),
  ];
}

export function DayLogs({ date }: { date: Date }) {
  const theme = useTheme<Theme>();
  const weightUnit = useTrackingStore((s) => s.weightUnit);
  const glucoseUnit = useAuthStore((s) => s.user?.glucose_unit) ?? 'mg/dL';
  const { data, isError, refetch } = useMonthLogs(date);
  const entries = data ? getDayEntries(data, date, { weight: weightUnit, glucose: glucoseUnit }) : [];

  return (
    <Box marginBottom="m">
      <Text variant="label" color="textSecondary" marginBottom="s">
        Logged this day
      </Text>
      {!data && isError ? (
        <Box alignItems="flex-start" gap="s">
          <Text variant="bodySmall" color="textSecondary">
            Your logs could not be loaded. Check your connection and try again.
          </Text>
          <Button title="Try Again" onPress={() => refetch()} variant="outline" size="sm" fullWidth={false} />
        </Box>
      ) : !data ? (
        <ActivityIndicator color={theme.colors.primary} style={{ alignSelf: 'flex-start' }} />
      ) : entries.length === 0 ? (
        <Text variant="bodySmall" color="textMuted">
          Nothing logged on this day.
        </Text>
      ) : (
        <Box gap="s">
          {entries.map((entry) => (
            <Box
              key={entry.key}
              flexDirection="row"
              alignItems="center"
              accessible
              accessibilityLabel={`${FEATURES[entry.feature].label}: ${entry.text}${
                entry.loggedAt ? `, ${format(new Date(entry.loggedAt), 'h:mm a')}` : ''
              }`}
            >
              <FeatureIcon feature={entry.feature} size={32} />
              <Box flex={1} marginHorizontal="s">
                <Text variant="bodySmall" color="textPrimary">
                  {entry.text}
                </Text>
              </Box>
              {entry.loggedAt && (
                <Text variant="caption" color="textMuted">
                  {format(new Date(entry.loggedAt), 'h:mm a')}
                </Text>
              )}
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}
