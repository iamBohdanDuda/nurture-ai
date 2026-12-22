import React, { useState, useEffect } from 'react';
import { addDays, startOfDay } from 'date-fns';
import { useTheme } from '@shopify/restyle';
import { CalendarIcon, CaretLeftIcon, CaretRightIcon } from 'phosphor-react-native';
import { Box, Text } from '@/theme/restyleComponents';
import { Touchable } from '@/components/primitives/Touchable';
import {
  formatDate,
  getGestationalAge,
  getStartFromDueDate,
  toLocalCalendarDate,
} from '@/utils/date';
import { type Theme } from '@/theme/theme';

interface CalendarPickerProps {
  selectedDate: Date | string | null;
  onSelectDate: (date: Date) => void;
  minDate?: Date;
  maxDate?: Date;
  minYear?: number;
  allowFutureDates?: boolean;
  mode?: 'start' | 'due' | 'scan';
  showPresets?: boolean;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MIN_YEAR_DEFAULT = 2020;

export function CalendarPicker({
  selectedDate,
  onSelectDate,
  minDate,
  maxDate,
  minYear = MIN_YEAR_DEFAULT,
  allowFutureDates = false,
  mode = 'start',
  showPresets = mode === 'start',
}: CalendarPickerProps) {
  const theme = useTheme<Theme>();

  const effectiveMaxDate = startOfDay(
    maxDate ?? (allowFutureDates || mode === 'due' ? addDays(new Date(), 310) : new Date())
  );
  const effectiveMinDate = minDate ? startOfDay(minDate) : new Date(minYear, 0, 1);

  const validSelectedDate = toLocalCalendarDate(selectedDate);
  const initialDate = validSelectedDate ?? startOfDay(new Date());

  const [currentMonth, setCurrentMonth] = useState(initialDate.getMonth());
  const [currentYear, setCurrentYear] = useState(Math.max(minYear, initialDate.getFullYear()));

  // Sync visible month when parent switches dating mode or passes a new date.
  useEffect(() => {
    const parsed = toLocalCalendarDate(selectedDate);
    if (parsed) {
      setCurrentMonth(parsed.getMonth());
      setCurrentYear(Math.max(minYear, parsed.getFullYear()));
    }
  }, [selectedDate, minYear]);

  const handlePrevMonth = () => {
    if (
      currentYear < effectiveMinDate.getFullYear() ||
      (currentYear === effectiveMinDate.getFullYear() && currentMonth <= effectiveMinDate.getMonth())
    ) {
      return;
    }
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => Math.max(effectiveMinDate.getFullYear(), y - 1));
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (
      currentYear > effectiveMaxDate.getFullYear() ||
      (currentYear === effectiveMaxDate.getFullYear() && currentMonth >= effectiveMaxDate.getMonth())
    ) {
      return;
    }
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(currentYear, currentMonth, 1).getDay();

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  const isDisabledDay = (day: number) => {
    const date = startOfDay(new Date(currentYear, currentMonth, day));
    return date > effectiveMaxDate || date < effectiveMinDate;
  };

  const handleSelectDay = (day: number) => {
    const picked = new Date(currentYear, currentMonth, day, 12, 0, 0);
    if (isDisabledDay(day)) return;
    onSelectDate(picked);
  };

  const applyPresetWeeksAgo = (weeks: number) => {
    const date = addDays(startOfDay(new Date()), -weeks * 7);
    const bounded = date < effectiveMinDate ? effectiveMinDate : date;
    setCurrentMonth(bounded.getMonth());
    setCurrentYear(bounded.getFullYear());
    onSelectDate(new Date(bounded.getFullYear(), bounded.getMonth(), bounded.getDate(), 12, 0, 0));
  };

  const isSelectedDay = (day: number) => {
    if (!validSelectedDate) return false;
    return (
      validSelectedDate.getDate() === day &&
      validSelectedDate.getMonth() === currentMonth &&
      validSelectedDate.getFullYear() === currentYear
    );
  };

  const summaryLabel = (() => {
    if (!validSelectedDate) return '';
    const dateStr = formatDate(validSelectedDate, 'MMM d, yyyy');
    if (mode === 'due') {
      const start = getStartFromDueDate(validSelectedDate);
      const ga = getGestationalAge(start);
      return `${dateStr} • Week ${ga.label}`;
    }
    if (mode === 'scan') {
      return `Scan date: ${dateStr}`;
    }
    const ga = getGestationalAge(validSelectedDate);
    return `${dateStr} • Week ${ga.label}`;
  })();

  const isPrevDisabled =
    currentYear < effectiveMinDate.getFullYear() ||
    (currentYear === effectiveMinDate.getFullYear() && currentMonth <= effectiveMinDate.getMonth());
  const isNextDisabled =
    currentYear > effectiveMaxDate.getFullYear() ||
    (currentYear === effectiveMaxDate.getFullYear() && currentMonth >= effectiveMaxDate.getMonth());

  return (
    <Box
      backgroundColor="primaryBackground"
      borderRadius="l"
      padding="m"
      borderWidth={1}
      borderColor="border"
      width="100%"
    >
      {/* Month & Year Navigation Header */}
      <Box
        flexDirection="row"
        alignItems="center"
        justifyContent="space-between"
        marginBottom="m"
      >
        <Touchable
          onPress={handlePrevMonth}
          disabled={isPrevDisabled}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Previous month"
        >
          <Box
            width={36}
            height={36}
            borderRadius="full"
            backgroundColor="inputBackground"
            alignItems="center"
            justifyContent="center"
            opacity={isPrevDisabled ? 0.3 : 1}
          >
            <CaretLeftIcon size={20} color={theme.colors.textPrimary} weight="bold" />
          </Box>
        </Touchable>

        <Text variant="h3" textAlign="center" style={{ flexShrink: 1 }}>
          {monthNames[currentMonth]} {currentYear}
        </Text>

        <Touchable
          onPress={handleNextMonth}
          disabled={isNextDisabled}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Next month"
        >
          <Box
            width={36}
            height={36}
            borderRadius="full"
            backgroundColor="inputBackground"
            alignItems="center"
            justifyContent="center"
            opacity={isNextDisabled ? 0.3 : 1}
          >
            <CaretRightIcon size={20} color={theme.colors.textPrimary} weight="bold" />
          </Box>
        </Touchable>
      </Box>

      {/* Weekday Row Header */}
      <Box flexDirection="row" marginBottom="s">
        {WEEKDAYS.map((day) => (
          <Box key={day} flex={1} alignItems="center">
            <Text variant="caption" color="textMuted" weight="semibold">
              {day}
            </Text>
          </Box>
        ))}
      </Box>

      {/* Days Grid */}
      <Box flexDirection="row" flexWrap="wrap">
        {Array.from({ length: firstDayOfWeek }).map((_, i) => (
          <Box key={`empty-${i}`} width="14.28%" height={38} />
        ))}

        {Array.from({ length: daysInMonth }).map((_, i) => {
          const day = i + 1;
          const selected = isSelectedDay(day);
          const disabled = isDisabledDay(day);

          return (
            <Box key={`day-${day}`} width="14.28%" height={38} alignItems="center" justifyContent="center">
              <Touchable
                disabled={disabled}
                onPress={() => handleSelectDay(day)}
                style={{ width: 34, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center' }}
              >
                <Box
                  width={34}
                  height={34}
                  borderRadius="full"
                  alignItems="center"
                  justifyContent="center"
                  backgroundColor={selected ? 'primary' : 'transparent'}
                  borderWidth={selected ? 2 : 0}
                  borderColor={selected ? 'primaryDark' : 'transparent'}
                >
                  <Text
                    variant="bodySmall"
                    weight={selected ? 'bold' : 'regular'}
                    color={
                      selected
                        ? 'textInverse'
                        : disabled
                        ? 'textMuted'
                        : 'textPrimary'
                    }
                    style={disabled ? { opacity: 0.3 } : undefined}
                  >
                    {day}
                  </Text>
                </Box>
              </Touchable>
            </Box>
          );
        })}
      </Box>

      {/* Quick Preset Shortcuts */}
      {showPresets && (
        <Box marginTop="m" paddingTop="s" borderTopWidth={1} borderColor="border">
          <Text variant="caption" color="textMuted" marginBottom="xs">
            Quick Shortcuts:
          </Text>
          <Box flexDirection="row" flexWrap="wrap" gap="xs">
            {[
              { label: 'Today', weeks: 0 },
              { label: '4 wks ago', weeks: 4 },
              { label: '8 wks ago', weeks: 8 },
              { label: '12 wks ago', weeks: 12 },
            ].map((preset) => (
              <Touchable key={preset.label} onPress={() => applyPresetWeeksAgo(preset.weeks)}>
                <Box
                  backgroundColor="primaryLight"
                  borderRadius="s"
                  paddingHorizontal="s"
                  paddingVertical="xs"
                >
                  <Text variant="caption" color="primary" weight="semibold">
                    {preset.label}
                  </Text>
                </Box>
              </Touchable>
            ))}
          </Box>
        </Box>
      )}

      {/* Selected Date Summary Banner */}
      {validSelectedDate && (
        <Box
          marginTop="m"
          backgroundColor="primaryLight"
          borderRadius="m"
          padding="s"
          alignItems="center"
        >
          <Box flexDirection="row" alignItems="center" gap="xs">
            <CalendarIcon size={16} color={theme.colors.primaryDark} weight="fill" />
            <Text variant="bodySmall" color="primaryDark" weight="semibold" style={{ flexShrink: 1 }}>
              {summaryLabel}
            </Text>
          </Box>
        </Box>
      )}
    </Box>
  );
}
