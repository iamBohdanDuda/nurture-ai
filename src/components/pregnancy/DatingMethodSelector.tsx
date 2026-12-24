import React from 'react';
import { Switch } from 'react-native';
import { useTheme } from '@shopify/restyle';
import {
  CalendarIcon,
  LockIcon,
  LockOpenIcon,
  MinusIcon,
  PlusIcon,
  StethoscopeIcon,
} from 'phosphor-react-native';
import { Box, Text } from '@/theme/restyleComponents';
import { Touchable } from '@/components/primitives/Touchable';
import { CalendarPicker } from '@/components/ui/CalendarPicker';
import {
  formatDate,
  formatGestationalAge,
  getDueDate,
  getDueDateFromUltrasound,
  getGestationalAge,
  getStartFromDueDate,
  toISODateKey,
  toLocalCalendarDate,
} from '@/utils/date';
import { type DatingSource } from '@/types/database';
import { type Theme } from '@/theme/theme';

export interface DatingMethodValue {
  datingSource: DatingSource;
  obLockEnabled: boolean;
  pregnancyStartDate: Date | null;
  dueDate: Date | null;
  ultrasoundDate: Date | null;
  ultrasoundGaWeeks: number;
  ultrasoundGaDays: number;
}

export interface ResolvedDatingPayload {
  pregnancy_start_date: string;
  dating_source: DatingSource;
  locked_due_date: string | null;
  ultrasound_date: string | null;
  ultrasound_ga_days: number | null;
  ob_lock_enabled: boolean;
}

/**
 * Converts selector state into the backwards-compatible DB payload.
 * Returns null if the user has not yet chosen the required date for the active mode.
 */
export function buildDatingPayload(value: DatingMethodValue): ResolvedDatingPayload | null {
  if (value.datingSource === 'doctor_edd') {
    const due = toLocalCalendarDate(value.dueDate);
    if (!due) return null;
    const start = getStartFromDueDate(due);
    return {
      pregnancy_start_date: toISODateKey(start) ?? '',
      dating_source: 'doctor_edd',
      locked_due_date: toISODateKey(due),
      ultrasound_date: null,
      ultrasound_ga_days: null,
      ob_lock_enabled: true,
    };
  }

  if (value.datingSource === 'ultrasound') {
    const scanDate = toLocalCalendarDate(value.ultrasoundDate);
    if (!scanDate) return null;
    const gaWeeks = Math.max(4, Math.min(42, Math.floor(value.ultrasoundGaWeeks)));
    const gaDays = gaWeeks >= 42 ? 0 : Math.max(0, Math.min(6, Math.floor(value.ultrasoundGaDays)));
    const totalGaDays = gaWeeks * 7 + gaDays;
    const derivedDue = getDueDateFromUltrasound(scanDate, gaWeeks, gaDays);
    if (!derivedDue) return null;
    const start = getStartFromDueDate(derivedDue);
    return {
      pregnancy_start_date: toISODateKey(start) ?? '',
      dating_source: 'ultrasound',
      locked_due_date: value.obLockEnabled ? toISODateKey(derivedDue) : null,
      ultrasound_date: toISODateKey(scanDate),
      ultrasound_ga_days: totalGaDays,
      ob_lock_enabled: value.obLockEnabled,
    };
  }

  const start = toLocalCalendarDate(value.pregnancyStartDate);
  if (!start) return null;
  return {
    pregnancy_start_date: toISODateKey(start) ?? '',
    dating_source: 'lmp',
    locked_due_date: null,
    ultrasound_date: null,
    ultrasound_ga_days: null,
    ob_lock_enabled: false,
  };
}

interface DatingMethodSelectorProps {
  value: DatingMethodValue;
  onChange: (next: DatingMethodValue) => void;
}

const MODE_OPTIONS: Array<{
  key: DatingSource;
  label: string;
  hint: string;
}> = [
  { key: 'doctor_edd', label: 'OB Due Date', hint: 'Locked' },
  { key: 'ultrasound', label: 'Ultrasound', hint: 'Scan + GA' },
  { key: 'lmp', label: 'Last Period', hint: 'LMP' },
];

export function DatingMethodSelector({ value, onChange }: DatingMethodSelectorProps) {
  const theme = useTheme<Theme>();

  const selectMode = (mode: DatingSource) => {
    const existingDue =
      toLocalCalendarDate(value.dueDate) ??
      (value.pregnancyStartDate ? getDueDate(value.pregnancyStartDate) : null) ??
      null;
    const existingStart =
      toLocalCalendarDate(value.pregnancyStartDate) ??
      (existingDue ? getStartFromDueDate(existingDue) : null) ??
      null;

    if (mode === 'doctor_edd') {
      onChange({
        ...value,
        datingSource: 'doctor_edd',
        obLockEnabled: true,
        dueDate: existingDue,
      });
      return;
    }

    if (mode === 'ultrasound') {
      onChange({
        ...value,
        datingSource: 'ultrasound',
        obLockEnabled: true,
        ultrasoundDate: toLocalCalendarDate(value.ultrasoundDate) ?? new Date(),
      });
      return;
    }

    onChange({
      ...value,
      datingSource: 'lmp',
      obLockEnabled: false,
      pregnancyStartDate: existingStart,
    });
  };

  const adjustWeeks = (delta: number) => {
    const nextWeeks = Math.max(4, Math.min(42, value.ultrasoundGaWeeks + delta));
    const nextDays = nextWeeks >= 42 ? 0 : value.ultrasoundGaDays;
    onChange({ ...value, ultrasoundGaWeeks: nextWeeks, ultrasoundGaDays: nextDays });
  };

  const adjustDays = (delta: number) => {
    if (value.ultrasoundGaWeeks >= 42 && delta > 0) return;
    const nextDays = Math.max(0, Math.min(6, value.ultrasoundGaDays + delta));
    onChange({ ...value, ultrasoundGaDays: nextDays });
  };

  const resolved = buildDatingPayload(value);
  const resolvedDueDate = resolved
    ? toLocalCalendarDate(resolved.locked_due_date ?? getDueDate(resolved.pregnancy_start_date))
    : null;
  const resolvedGa = resolved ? getGestationalAge(resolved.pregnancy_start_date) : null;

  return (
    <Box width="100%" gap="m">
      {/* 3-Mode Segmented Control */}
      <Box
        flexDirection="row"
        backgroundColor="warmSurfaceSoft"
        borderRadius="l"
        padding="xs"
        borderWidth={1}
        borderColor="border"
        gap="xs"
      >
        {MODE_OPTIONS.map((opt) => {
          const active = value.datingSource === opt.key;
          return (
            <Touchable
              key={opt.key}
              style={{ flex: 1 }}
              flex={1}
              onPress={() => selectMode(opt.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${opt.label} dating method`}
            >
              <Box
                alignItems="center"
                justifyContent="center"
                paddingVertical="s"
                paddingHorizontal="xs"
                borderRadius="m"
                backgroundColor={active ? 'surfaceElevated' : 'transparent'}
                borderWidth={active ? 1 : 0}
                borderColor={active ? 'primary' : 'transparent'}
              >
                <Box flexDirection="row" alignItems="center" gap="xs">
                  {opt.key === 'doctor_edd' && (
                    <LockIcon
                      size={13}
                      color={active ? theme.colors.primary : theme.colors.textMuted}
                      weight={active ? 'fill' : 'regular'}
                    />
                  )}
                  {opt.key === 'ultrasound' && (
                    <StethoscopeIcon
                      size={13}
                      color={active ? theme.colors.primary : theme.colors.textMuted}
                      weight={active ? 'fill' : 'regular'}
                    />
                  )}
                  {opt.key === 'lmp' && (
                    <CalendarIcon
                      size={13}
                      color={active ? theme.colors.primary : theme.colors.textMuted}
                      weight={active ? 'fill' : 'regular'}
                    />
                  )}
                  <Text
                    variant="caption"
                    weight={active ? 'bold' : 'semibold'}
                    color={active ? 'primaryDark' : 'textSecondary'}
                    numberOfLines={1}
                  >
                    {opt.label}
                  </Text>
                </Box>
                <Text variant="micro" color={active ? 'primary' : 'textMuted'}>
                  {opt.hint}
                </Text>
              </Box>
            </Touchable>
          );
        })}
      </Box>

      {/* Active Mode Picker */}
      {value.datingSource === 'doctor_edd' && (
        <Box gap="s">
          <Text variant="caption" color="textSecondary">
            Pick the exact due date your doctor or midwife confirmed. OB-Lock keeps this date fixed.
          </Text>
          <CalendarPicker
            selectedDate={value.dueDate}
            onSelectDate={(date) => onChange({ ...value, dueDate: date, obLockEnabled: true })}
            allowFutureDates
            mode="due"
            showPresets={false}
          />
        </Box>
      )}

      {value.datingSource === 'ultrasound' && (
        <Box gap="m">
          <Text variant="caption" color="textSecondary">
            Select your ultrasound scan date and the gestational age shown on the report.
          </Text>
          <CalendarPicker
            selectedDate={value.ultrasoundDate}
            onSelectDate={(date) => onChange({ ...value, ultrasoundDate: date })}
            mode="scan"
            showPresets={false}
          />

          {/* Gestational Age at Scan Steppers */}
          <Box
            backgroundColor="surfaceElevated"
            borderRadius="l"
            padding="m"
            borderWidth={1}
            borderColor="border"
            gap="s"
          >
            <Box flexDirection="row" justifyContent="space-between" alignItems="center">
              <Text variant="label" color="textPrimary">
                Age at Ultrasound
              </Text>
              <Box backgroundColor="primaryLight" paddingHorizontal="s" paddingVertical="xs" borderRadius="full">
                <Text variant="caption" weight="bold" color="primaryDark">
                  {formatGestationalAge(value.ultrasoundGaWeeks, value.ultrasoundGaDays)}
                </Text>
              </Box>
            </Box>

            <Box flexDirection="row" gap="m">
              <Box flex={1} gap="xs">
                <Text variant="micro" color="textMuted">
                  WEEKS (4–42)
                </Text>
                <Box
                  flexDirection="row"
                  alignItems="center"
                  justifyContent="space-between"
                  backgroundColor="mainBackground"
                  borderRadius="m"
                  padding="xs"
                  borderWidth={1}
                  borderColor="border"
                >
                  <Touchable
                    onPress={() => adjustWeeks(-1)}
                    accessibilityRole="button"
                    accessibilityLabel="Decrease ultrasound weeks"
                  >
                    <Box
                      width={32}
                      height={32}
                      borderRadius="full"
                      backgroundColor="surfaceElevated"
                      alignItems="center"
                      justifyContent="center"
                    >
                      <MinusIcon size={15} color={theme.colors.textPrimary} weight="bold" />
                    </Box>
                  </Touchable>
                  <Text variant="body" weight="bold" color="textPrimary">
                    {value.ultrasoundGaWeeks}w
                  </Text>
                  <Touchable
                    onPress={() => adjustWeeks(1)}
                    accessibilityRole="button"
                    accessibilityLabel="Increase ultrasound weeks"
                  >
                    <Box
                      width={32}
                      height={32}
                      borderRadius="full"
                      backgroundColor="surfaceElevated"
                      alignItems="center"
                      justifyContent="center"
                    >
                      <PlusIcon size={15} color={theme.colors.textPrimary} weight="bold" />
                    </Box>
                  </Touchable>
                </Box>
              </Box>

              <Box flex={1} gap="xs">
                <Text variant="micro" color="textMuted">
                  DAYS (0–6)
                </Text>
                <Box
                  flexDirection="row"
                  alignItems="center"
                  justifyContent="space-between"
                  backgroundColor="mainBackground"
                  borderRadius="m"
                  padding="xs"
                  borderWidth={1}
                  borderColor="border"
                >
                  <Touchable
                    onPress={() => adjustDays(-1)}
                    accessibilityRole="button"
                    accessibilityLabel="Decrease ultrasound days"
                  >
                    <Box
                      width={32}
                      height={32}
                      borderRadius="full"
                      backgroundColor="surfaceElevated"
                      alignItems="center"
                      justifyContent="center"
                    >
                      <MinusIcon size={15} color={theme.colors.textPrimary} weight="bold" />
                    </Box>
                  </Touchable>
                  <Text variant="body" weight="bold" color="textPrimary">
                    {value.ultrasoundGaDays}d
                  </Text>
                  <Touchable
                    onPress={() => adjustDays(1)}
                    accessibilityRole="button"
                    accessibilityLabel="Increase ultrasound days"
                  >
                    <Box
                      width={32}
                      height={32}
                      borderRadius="full"
                      backgroundColor="surfaceElevated"
                      alignItems="center"
                      justifyContent="center"
                    >
                      <PlusIcon size={15} color={theme.colors.textPrimary} weight="bold" />
                    </Box>
                  </Touchable>
                </Box>
              </Box>
            </Box>

            <Box
              flexDirection="row"
              alignItems="center"
              justifyContent="space-between"
              paddingTop="s"
              borderTopWidth={1}
              borderColor="border"
            >
              <Box flex={1} marginRight="s">
                <Text variant="bodySmall" weight="semibold" color="textPrimary">
                  Lock doctor-confirmed date (OB-Lock)
                </Text>
                <Text variant="caption" color="textMuted">
                  Never overwritten by period-based estimates
                </Text>
              </Box>
              <Switch
                value={value.obLockEnabled}
                onValueChange={(checked) => onChange({ ...value, obLockEnabled: checked })}
                trackColor={{ true: theme.colors.primary, false: theme.colors.switchTrackOff }}
                thumbColor={theme.colors.white}
                accessibilityLabel="Lock doctor-confirmed due date"
              />
            </Box>
          </Box>
        </Box>
      )}

      {value.datingSource === 'lmp' && (
        <Box gap="s">
          <Text variant="caption" color="textSecondary">
            Select the first day of your last menstrual period. You can lock a doctor-confirmed date later in Settings.
          </Text>
          <CalendarPicker
            selectedDate={value.pregnancyStartDate}
            onSelectDate={(date) => onChange({ ...value, pregnancyStartDate: date, obLockEnabled: false })}
            mode="start"
            showPresets
          />
        </Box>
      )}

      {/* Live Preview Summary */}
      {resolved && resolvedDueDate && resolvedGa && (
        <Box
          backgroundColor={resolved.ob_lock_enabled ? 'primaryLight' : 'warmSurfaceSoft'}
          borderRadius="l"
          padding="m"
          borderWidth={1}
          borderColor={resolved.ob_lock_enabled ? 'primary' : 'border'}
        >
          <Box flexDirection="row" alignItems="center" justifyContent="space-between" marginBottom="xs">
            <Box flexDirection="row" alignItems="center" gap="xs">
              {resolved.ob_lock_enabled ? (
                <LockIcon size={15} color={theme.colors.primary} weight="fill" />
              ) : (
                <LockOpenIcon size={15} color={theme.colors.textMuted} />
              )}
              <Text
                variant="overline"
                weight="bold"
                color={resolved.ob_lock_enabled ? 'primaryDark' : 'textSecondary'}
              >
                {resolved.ob_lock_enabled ? 'OB-LOCK ACTIVE' : 'ESTIMATED FROM LMP'}
              </Text>
            </Box>
            <Text variant="caption" weight="bold" color="textPrimary">
              Week {resolvedGa.label}
            </Text>
          </Box>
          <Text variant="bodySmall" color="textPrimary" weight="semibold">
            {resolved.ob_lock_enabled ? 'Confirmed due date: ' : 'Estimated due date: '}
            {formatDate(resolvedDueDate, 'MMMM d, yyyy')}
          </Text>
          <Text variant="caption" color="textSecondary" marginTop="xs">
            Doctor-confirmed ultrasound dates are never overwritten by LMP estimates.
          </Text>
        </Box>
      )}
    </Box>
  );
}
