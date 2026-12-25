import React, { useState, useMemo } from 'react';
import {
  View,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@shopify/restyle';
import { LinearGradient } from 'expo-linear-gradient';
import { CalendarIcon, CaretLeftIcon, CaretRightIcon, CheckCircleIcon, CircleIcon, ClockIcon, FlagIcon, LockIcon, PlantIcon, SparkleIcon, StarIcon } from 'phosphor-react-native';
import { router } from 'expo-router';
import {
  format,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isSameDay,
  isSameMonth,
  addMonths,
  subMonths,
  differenceInDays,
  addDays,
  startOfDay,
  isValid,
} from 'date-fns';

import { Box, Text } from '@/theme/restyleComponents';
import { ModalHeader } from '@/components/layout/ModalHeader';
import appTheme, { type Theme, GRADIENTS, STAGE_COLORS } from '@/theme/theme';
import { FONT_FAMILIES, TYPE_SCALE } from '@/theme/typography';
import { usePregnancyWeek } from '@/hooks/usePregnancyWeek';
import { DayLogs } from '../components/DayLogs';
import { useMonthLogs } from '../hooks/useMonthLogs';
import { useTrackingStore } from '@/stores/trackingStore';
import { getMultipleWeekNote, getWeekInfo } from '@/utils/pregnancy';
import { formatTrimesterLabel, toISODateKey } from '@/utils/date';
import { PREGNANCY_TOTAL_WEEKS } from '@/core/constants';

// Medical and clinical prenatal milestones
interface PrenatalMilestone {
  id: string;
  startWeek: number;
  endWeek: number;
  title: string;
  category: 'ultrasound' | 'lab' | 'visit' | 'goal';
  description: string;
  recommendedWeek: string;
}

const PRENATAL_MILESTONES: PrenatalMilestone[] = [
  {
    id: 'm1',
    startWeek: 8,
    endWeek: 10,
    title: 'First Prenatal Visit & Dating Scan',
    category: 'ultrasound',
    description: 'Confirms viable pregnancy, checks fetal heartbeat, and sets official due date.',
    recommendedWeek: 'Weeks 8–10',
  },
  {
    id: 'm2',
    startWeek: 11,
    endWeek: 14,
    title: 'Nuchal Translucency (NT) & Early Screen',
    category: 'lab',
    description: 'Screens for chromosomal conditions (Down syndrome, Trisomy 18) alongside blood screening.',
    recommendedWeek: 'Weeks 11–13',
  },
  {
    id: 'm3',
    startWeek: 18,
    endWeek: 22,
    title: 'Mid-Pregnancy Anatomy Ultrasound',
    category: 'ultrasound',
    description: 'Comprehensive head-to-toe examination of baby organs, brain, heart, spine, and optional gender reveal.',
    recommendedWeek: 'Weeks 18–22',
  },
  {
    id: 'm4',
    startWeek: 24,
    endWeek: 28,
    title: 'Glucose Tolerance Screening',
    category: 'lab',
    description: 'Evaluates blood sugar regulation to screen for gestational diabetes.',
    recommendedWeek: 'Weeks 24–28',
  },
  {
    id: 'm5',
    startWeek: 28,
    endWeek: 28,
    title: 'Rh Antibody Screen & Tdap Booster',
    category: 'lab',
    description: 'Protective antibody checks for Rh-negative moms; whooping cough booster to pass immunity to baby.',
    recommendedWeek: 'Week 28',
  },
  {
    id: 'm6',
    startWeek: 32,
    endWeek: 34,
    title: 'Third Trimester Growth & Position Check',
    category: 'ultrasound',
    description: 'Monitors baby growth velocity, amniotic fluid volume, and head-down positioning.',
    recommendedWeek: 'Weeks 32–34',
  },
  {
    id: 'm7',
    startWeek: 35,
    endWeek: 37,
    title: 'Group B Strep (GBS) Screening & Weekly Care',
    category: 'lab',
    description: 'Routine swab test; prenatal checkups increase to weekly until labor starts.',
    recommendedWeek: 'Weeks 36–37',
  },
  {
    id: 'm8',
    startWeek: 39,
    endWeek: 40,
    title: 'Estimated Due Week Window',
    category: 'goal',
    description: 'Full term! Only ~4% arrive on the exact date. Watch calmly for regular contractions or water breaking.',
    recommendedWeek: 'Weeks 39–40',
  },
  {
    id: 'm9',
    startWeek: 41,
    endWeek: 42,
    title: 'Late-Term Waiting & Provider Check-In',
    category: 'visit',
    description: 'Still common and calm. Discuss routine monitoring (e.g. NST / fluid checks) and next steps with your provider.',
    recommendedWeek: 'Weeks 41–42',
  },
];

export function PregnancyCalendarScreen() {
  const theme = useTheme<Theme>();
  const insets = useSafeAreaInsets();
  const {
    currentWeek,
    gestationalLabel,
    dueDate,
    effectiveStartDate,
    progress,
    daysRemaining,
    daysPastDue,
    trimester,
    isWaitingMode,
    isObLocked,
    babyCount,
    babyLabels,
    isMultiple,
    expectedDeliveryWindow,
    daysToWindowStart,
    isPausedLoss,
    sizeDisplayMode,
  } = usePregnancyWeek();

  // Tracking data for calendar activity dots
  const { hydrationLogs, symptomLogs, kickLogs, mealLogs, weightLogs, glucoseLogs, bloodPressureLogs } =
    useTrackingStore();
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());
  const { data: monthLogs } = useMonthLogs(currentMonth);
  const activeDays = useMemo(() => {
    const onPhone = [hydrationLogs, symptomLogs, kickLogs, mealLogs, weightLogs, glucoseLogs, bloodPressureLogs];
    const logs = [...onPhone, ...Object.values(monthLogs ?? {})] as { logged_at: string }[][];
    return new Set(logs.flatMap((list) => list.map((log) => toISODateKey(log.logged_at))));
  }, [monthLogs, hydrationLogs, symptomLogs, kickLogs, mealLogs, weightLogs, glucoseLogs, bloodPressureLogs]);

  const [selectedDate, setSelectedDate] = useState<Date>(new Date());

  // Authoritative Day 0 honoring OB-Lock / ultrasound dating
  const startDate = useMemo(() => {
    if (effectiveStartDate && isValid(effectiveStartDate)) return effectiveStartDate;
    return addDays(startOfDay(new Date()), -(currentWeek * 7));
  }, [effectiveStartDate, currentWeek]);

  // Actual or estimated due date
  const calculatedDueDate = useMemo(() => {
    if (dueDate && isValid(dueDate)) return dueDate;
    return addDays(startDate, PREGNANCY_TOTAL_WEEKS * 7);
  }, [dueDate, startDate]);

  // Clinical W+D gestational calculation (0-based completed weeks + days 0–6) matching HomeScreen
  const getGestationalInfoForDate = (date: Date) => {
    const totalDays = differenceInDays(startOfDay(date), startOfDay(startDate));
    // After a loss the calendar is a plain log history: no weeks, stages or due date.
    if (totalDays < 0 || isPausedLoss) {
      return {
        isBefore: true,
        isAfter: false,
        isWaiting: false,
        week: 0,
        day: 0,
        label: '0+0',
        trimester: null as 1 | 2 | 3 | null,
        isDueDate: false,
        totalDays,
      };
    }
    const isDue = isSameDay(date, calculatedDueDate);
    const week = Math.floor(totalDays / 7);
    const day = totalDays % 7;
    const isWaiting = totalDays > PREGNANCY_TOTAL_WEEKS * 7 && totalDays <= 42 * 7;
    let t: 1 | 2 | 3 | null = null;
    if (week <= 12) t = 1;
    else if (week <= 27) t = 2;
    else t = 3;

    return {
      isBefore: false,
      isAfter: week > 42,
      isWaiting,
      week,
      day,
      label: `${week}+${day}`,
      trimester: t,
      isDueDate: isDue,
      totalDays,
    };
  };

  // Selected date info
  const selectedInfo = useMemo(() => {
    return getGestationalInfoForDate(selectedDate);
  }, [selectedDate, startDate, calculatedDueDate, isPausedLoss]);

  const selectedWeekInfo = useMemo(() => {
    const w = selectedInfo.week || currentWeek || 4;
    return getWeekInfo(w);
  }, [selectedInfo.week, currentWeek]);

  // Calendar matrix calculation into rows of 7 days
  const calendarWeeks = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(monthStart);
    const days = eachDayOfInterval({ start: monthStart, end: monthEnd });

    // Weekday of monthStart (0 = Sunday, 1 = Monday, ..., 6 = Saturday)
    // We display Mon-Sun (1 = Monday, 7 = Sunday)
    const startDayOfWeek = monthStart.getDay();
    // Convert so Monday = 0, Sunday = 6
    const offset = (startDayOfWeek + 6) % 7;

    const allSlots: (Date | null)[] = [
      ...Array.from({ length: offset }, () => null),
      ...days,
    ];

    // Pad trailing days to complete the 7-day row
    const remainder = allSlots.length % 7;
    if (remainder > 0) {
      const trailingPad = 7 - remainder;
      for (let i = 0; i < trailingPad; i++) {
        allSlots.push(null);
      }
    }

    // Split into arrays of exactly 7 items per week
    const weeks: (Date | null)[][] = [];
    for (let i = 0; i < allSlots.length; i += 7) {
      weeks.push(allSlots.slice(i, i + 7));
    }
    return weeks;
  }, [currentMonth]);

  const currentWeekInfo = getWeekInfo(currentWeek);
  const selectedMultipleNote = getMultipleWeekNote(selectedInfo.week || currentWeek, babyCount);

  return (
    <Box flex={1} backgroundColor="mainBackground">
      <ModalHeader
        title={isPausedLoss ? 'Calendar' : 'Pregnancy Calendar'}
        subtitle={isPausedLoss ? 'Your logged days' : 'Your Journey, Milestones & Waiting Window'}
        icon={CalendarIcon}
        iconColor={theme.colors.primary}
        iconBackgroundColor="primaryLight"
        onClose={() => router.back()}
        closeLabel="Close calendar"
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 24) + 32 }}
      >
        {/* Goal Hero Card */}
        <Box paddingHorizontal="m" paddingTop="m">
          <LinearGradient
            colors={GRADIENTS.primary}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroCard}
          >
            {/* Goal Row */}
            <Box flexDirection="row" alignItems="center" justifyContent="space-between" marginBottom="s">
              <Box
                flexDirection="row"
                alignItems="center"
                backgroundColor="surfaceFrosted"
                paddingHorizontal="s"
                paddingVertical="xs"
                borderRadius="full"
              >
                {isObLocked ? (
                  <LockIcon size={13} color={theme.colors.primaryDark} weight="fill" style={{ marginRight: 5 }} />
                ) : (
                  <FlagIcon size={13} color={theme.colors.primaryDark} weight="fill" style={{ marginRight: 5 }} />
                )}
                <Text variant="overline" weight="bold" color="primaryDark">
                  {isWaitingMode ? 'CALM WAITING MODE' : isObLocked ? 'OB-LOCKED TIMELINE' : 'ESTIMATED TIMELINE'}
                </Text>
              </Box>

              <Box
                backgroundColor="onPrimaryOverlay"
                paddingHorizontal="s"
                paddingVertical="xs"
                borderRadius="full"
              >
                <Text variant="caption" weight="semibold" color="textInverse">
                  {isPausedLoss
                    ? 'Timeline paused'
                    : isWaitingMode
                      ? `+${daysPastDue}d · Waiting mode`
                      : isMultiple && !isObLocked
                        ? daysToWindowStart > 0
                          ? `${daysToWindowStart}d to ${expectedDeliveryWindow.label}`
                          : `Window: ${expectedDeliveryWindow.label}`
                        : daysRemaining > 0
                          ? `${daysRemaining} days to go`
                          : 'Estimated due date'}
                </Text>
              </Box>
            </Box>

            {/* Current Stage */}
            <Box flexDirection="row" alignItems="center" gap="xs">
              <PlantIcon size={22} color={theme.colors.textInverse} weight="fill" />
              <Text variant="statValue" color="textInverse">
                {isPausedLoss
                  ? 'Paused Journey'
                  : sizeDisplayMode === 'comparison'
                    ? `Week ${gestationalLabel} · ${currentWeekInfo.comparisonName}`
                    : `Week ${gestationalLabel} · ${currentWeekInfo.babyLength}`}
              </Text>
            </Box>

            <Text variant="bodySmall" color="textInverse" style={{ opacity: 0.9, marginTop: 4 }}>
              {isPausedLoss
                ? 'Prenatal countdowns and alerts are paused.'
                : `${isMultiple ? `${babyCount === 2 ? 'Twins' : 'Triplets'} (${babyLabels.join(', ')}) · Typical window ${expectedDeliveryWindow.label} · ` : ''}${isObLocked ? 'Confirmed Due Date: ' : 'Estimated Due Date: '}${format(calculatedDueDate, 'MMMM d, yyyy')} (${formatTrimesterLabel(trimester)})`}
            </Text>

            {/* Progress Bar to Goal */}
            {!isPausedLoss && (
              <Box marginTop="m">
                <Box flexDirection="row" justifyContent="space-between" alignItems="center" marginBottom="xs">
                  <Text variant="caption" color="textInverse" style={{ opacity: 0.85 }}>
                    Journey Progress to Goal
                  </Text>
                  <Text variant="caption" weight="bold" color="textInverse">
                    {Math.round(progress)}%
                  </Text>
                </Box>
                <Box height={8} backgroundColor="onPrimaryOverlay" borderRadius="full" overflow="hidden">
                  <Box
                    height="100%"
                    backgroundColor="white"
                    borderRadius="full"
                    style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
                  />
                </Box>
              </Box>
            )}
          </LinearGradient>
        </Box>

        {/* Trimester Period Legend */}
        {!isPausedLoss && (
          <Box paddingHorizontal="m" marginTop="m">
            <Text variant="bodySmall" weight="semibold" color="textSecondary" marginBottom="s">
              Pregnancy Periods & Color Guide
            </Text>
            <Box flexDirection="row" flexWrap="wrap" gap="xs">
              <Box
                flexDirection="row"
                alignItems="center"
                backgroundColor="surfaceElevated"
                paddingHorizontal="s"
                paddingVertical="xs"
                borderRadius="s"
                borderWidth={1}
                borderColor="border"
              >
                <Box width={10} height={10} borderRadius="full" style={{ backgroundColor: STAGE_COLORS[1].bg, borderWidth: 1, borderColor: STAGE_COLORS[1].border }} marginRight="xs" />
                <Text variant="caption" color="textPrimary" weight="semibold">
                  1st Trim (W1–12)
                </Text>
              </Box>

              <Box
                flexDirection="row"
                alignItems="center"
                backgroundColor="surfaceElevated"
                paddingHorizontal="s"
                paddingVertical="xs"
                borderRadius="s"
                borderWidth={1}
                borderColor="border"
              >
                <Box width={10} height={10} borderRadius="full" style={{ backgroundColor: STAGE_COLORS[2].bg, borderWidth: 1, borderColor: STAGE_COLORS[2].border }} marginRight="xs" />
                <Text variant="caption" color="textPrimary" weight="semibold">
                  2nd Trim (W13–27)
                </Text>
              </Box>

              <Box
                flexDirection="row"
                alignItems="center"
                backgroundColor="surfaceElevated"
                paddingHorizontal="s"
                paddingVertical="xs"
                borderRadius="s"
                borderWidth={1}
                borderColor="border"
              >
                <Box width={10} height={10} borderRadius="full" style={{ backgroundColor: STAGE_COLORS[3].bg, borderWidth: 1, borderColor: STAGE_COLORS[3].border }} marginRight="xs" />
                <Text variant="caption" color="textPrimary" weight="semibold">
                  3rd Trim (W28–40)
                </Text>
              </Box>

              <Box
                flexDirection="row"
                alignItems="center"
                backgroundColor="surfaceElevated"
                paddingHorizontal="s"
                paddingVertical="xs"
                borderRadius="s"
                borderWidth={1}
                borderColor="border"
              >
                <Box width={10} height={10} borderRadius="full" style={{ backgroundColor: STAGE_COLORS.waiting.bg, borderWidth: 1, borderColor: STAGE_COLORS.waiting.border }} marginRight="xs" />
                <Text variant="caption" color="textPrimary" weight="semibold">
                  Waiting (W41–42)
                </Text>
              </Box>

              <Box
                flexDirection="row"
                alignItems="center"
                backgroundColor="surfaceElevated"
                paddingHorizontal="s"
                paddingVertical="xs"
                borderRadius="s"
                borderWidth={1}
                borderColor="border"
              >
                <StarIcon size={12} color={theme.colors.premium} weight="fill" style={{ marginRight: 4 }} />
                <Text variant="caption" color="textPrimary" weight="semibold">
                  Due Date
                </Text>
              </Box>
            </Box>
          </Box>
        )}

        {/* Interactive Month Calendar Section */}
        <Box paddingHorizontal="m" marginTop="m">
          <Box
            backgroundColor="surfaceElevated"
            borderRadius="xl"
            padding="m"
            borderWidth={1}
            borderColor="border"
            style={styles.calendarCard}
          >
            {/* Month Switcher Header */}
            <Box flexDirection="row" alignItems="center" justifyContent="space-between" marginBottom="m">
              <TouchableOpacity
                onPress={() => setCurrentMonth(subMonths(currentMonth, 1))}
                style={styles.navButton}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel="Previous month"
              >
                <CaretLeftIcon size={20} color={theme.colors.textPrimary} weight="bold" />
              </TouchableOpacity>

              <Box alignItems="center">
                <Text variant="h3" color="textPrimary" weight="bold">
                  {format(currentMonth, 'MMMM yyyy')}
                </Text>
                {isSameMonth(currentMonth, new Date()) && (
                  <Text variant="caption" color="primary" weight="semibold">
                    Current Month
                  </Text>
                )}
              </Box>

              <TouchableOpacity
                onPress={() => setCurrentMonth(addMonths(currentMonth, 1))}
                style={styles.navButton}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel="Next month"
              >
                <CaretRightIcon size={20} color={theme.colors.textPrimary} weight="bold" />
              </TouchableOpacity>
            </Box>

            {/* Days of Week Header */}
            <View style={styles.weekHeaderRow}>
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, idx) => (
                <View key={`dow-${idx}`} style={styles.weekHeaderCell}>
                  <Text variant="caption" color="textMuted" weight="semibold">
                    {day}
                  </Text>
                </View>
              ))}
            </View>

            {/* Calendar Weeks Matrix */}
            <View style={styles.weeksContainer}>
              {calendarWeeks.map((week, weekIdx) => (
                <View key={`week-${weekIdx}`} style={styles.weekRow}>
                  {week.map((date, dayIdx) => {
                    if (!date) {
                      return <View key={`empty-${weekIdx}-${dayIdx}`} style={styles.dayCellEmpty} />;
                    }

                    const isSelected = isSameDay(date, selectedDate);
                    const isToday = isSameDay(date, new Date());
                    const gest = getGestationalInfoForDate(date);
                    const hasActivity = activeDays.has(toISODateKey(date));

                    // Determine period style
                    let cellBg = theme.colors.mainBackground;
                    let borderColor: string = theme.colors.transparent;

                    if (gest.isDueDate) {
                      cellBg = STAGE_COLORS.due.bg;
                      borderColor = STAGE_COLORS.due.border;
                    } else if (gest.isWaiting) {
                      cellBg = STAGE_COLORS.waiting.bg;
                    } else if (gest.trimester) {
                      cellBg = STAGE_COLORS[gest.trimester as 1 | 2 | 3].bg;
                    }

                    return (
                      <TouchableOpacity
                        key={date.toISOString()}
                        onPress={() => setSelectedDate(date)}
                        activeOpacity={0.7}
                        accessibilityRole="button"
                        accessibilityLabel={`${format(date, 'EEEE, MMMM d')}${hasActivity ? ', has logs' : ''}`}
                        accessibilityState={{ selected: isSelected }}
                        style={[
                          styles.dayCell,
                          {
                            backgroundColor: cellBg,
                            borderColor: isSelected
                              ? theme.colors.primaryDark
                              : isToday
                              ? theme.colors.primary
                              : borderColor,
                            borderWidth: isSelected ? 2 : isToday ? 1.5 : gest.isDueDate ? 1 : 0,
                          },
                        ]}
                      >
                        {/* Due Date Star */}
                        {gest.isDueDate && (
                          <StarIcon
                            size={10}
                            color={theme.colors.premium}
                            weight="fill"
                            style={{ position: 'absolute', top: 2, right: 3 }}
                          />
                        )}

                        {/* Date Number */}
                        <Text
                          style={[
                            styles.dayNumber,
                            {
                              color: theme.colors.textPrimary,
                              fontFamily: isToday || isSelected ? FONT_FAMILIES.bold : FONT_FAMILIES.semibold,
                            },
                          ]}
                        >
                          {format(date, 'd')}
                        </Text>

                        {/* Gestational Week indicator at start of each completed week (+0) */}
                        {gest.week > 0 && gest.day === 0 && !gest.isDueDate && (
                          <Text style={[styles.weekLabel, { color: theme.colors.textPrimary }]}>
                            W{gest.week}
                          </Text>
                        )}

                        {/* Today Pill or Dot */}
                        {isToday && (
                          <View style={[styles.todayIndicator, { backgroundColor: theme.colors.primary }]} />
                        )}

                        {/* Logged Health Activity Dot */}
                        {hasActivity && !isToday && (
                          <View style={[styles.activityDot, { backgroundColor: theme.colors.textSecondary }]} />
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ))}
            </View>
          </Box>
        </Box>

        {/* Selected Day Inspector & Milestones */}
        <Box paddingHorizontal="m" marginTop="m">
          <Box
            backgroundColor="surfaceElevated"
            borderRadius="l"
            padding="m"
            borderWidth={1}
            borderColor="border"
            style={styles.inspectorCard}
          >
            {/* Header: Date + Gestational Badge */}
            <Box flexDirection="row" alignItems="center" justifyContent="space-between" marginBottom="s">
              <Box flex={1}>
                <Text variant="caption" color="textMuted">
                  {isSameDay(selectedDate, new Date()) ? 'TODAY' : 'SELECTED DATE'}
                </Text>
                <Text variant="h3" color="textPrimary" weight="bold">
                  {format(selectedDate, 'EEEE, MMMM d, yyyy')}
                </Text>
              </Box>

              {!selectedInfo.isBefore && (
                <Box
                  backgroundColor="primaryLight"
                  paddingHorizontal="s"
                  paddingVertical="xs"
                  borderRadius="m"
                >
                  <Text
                    variant="caption"
                    weight="bold"
                    color="primaryDark"
                  >
                    Week {selectedInfo.label}
                  </Text>
                </Box>
              )}
            </Box>

            {/* Stage Description & Estimated Measurements */}
            {!isPausedLoss && selectedInfo.week > 0 && (
              <Box
                backgroundColor="mainBackground"
                borderRadius="m"
                padding="m"
                marginTop="xs"
                marginBottom="s"
              >
                <Box flexDirection="row" alignItems="center" marginBottom="xs">
                  <PlantIcon size={22} color={theme.colors.primary} weight="fill" style={{ marginRight: 8 }} />
                  <Box flex={1}>
                    <Text variant="body" weight="semibold" color="textPrimary">
                      {sizeDisplayMode === 'comparison'
                        ? `${isMultiple ? 'Per baby: ' : ''}${selectedWeekInfo.comparisonName} (${selectedWeekInfo.babyLength} ${selectedWeekInfo.lengthBasis.toUpperCase()}, ${selectedWeekInfo.babyWeight})`
                        : `Est. ${selectedWeekInfo.babyLength} (${selectedWeekInfo.lengthBasis.toUpperCase()}), ${selectedWeekInfo.babyWeight}${isMultiple ? ' each' : ''}`}
                    </Text>
                    <Text variant="caption" color="textSecondary">
                      {selectedWeekInfo.description}
                    </Text>
                    {selectedMultipleNote && (
                      <Text variant="caption" color="primaryDark" marginTop="xs">
                        {selectedMultipleNote}
                      </Text>
                    )}
                  </Box>
                </Box>
              </Box>
            )}

            {startOfDay(selectedDate) <= new Date() && <DayLogs date={selectedDate} />}

            {/* Distance to EDD / Calm waiting status */}
            {!isPausedLoss && (
              <Box flexDirection="row" alignItems="center" marginTop="xs" marginBottom="m">
                <FlagIcon size={16} color={theme.colors.primary} style={{ marginRight: 6 }} />
                <Text variant="bodySmall" color="textSecondary">
                  {differenceInDays(startOfDay(calculatedDueDate), startOfDay(selectedDate)) > 0
                    ? `${differenceInDays(startOfDay(calculatedDueDate), startOfDay(selectedDate))} days until estimated due date`
                    : isSameDay(selectedDate, calculatedDueDate)
                    ? 'Estimated due date (40+0)'
                    : `${Math.abs(differenceInDays(startOfDay(calculatedDueDate), startOfDay(selectedDate)))} days past EDD — calm waiting window`}
                </Text>
              </Box>
            )}

            {/* Ask AI Action Button */}
            <TouchableOpacity
              onPress={() => {
                router.back();
                setTimeout(() => {
                  router.push('/(tabs)/chat');
                }, 150);
              }}
              activeOpacity={0.85}
            >
              <Box
                flexDirection="row"
                alignItems="center"
                justifyContent="center"
                backgroundColor="primaryLight"
                paddingVertical="s"
                paddingHorizontal="m"
                borderRadius="m"
              >
                <SparkleIcon size={16} color={theme.colors.primary} weight="fill" style={{ marginRight: 6 }} />
                <Text variant="bodySmall" weight="semibold" color="primaryDark">
                  {isPausedLoss ? 'Ask NurtureAI' : `Ask NurtureAI about Week ${selectedInfo.week || currentWeek}`}
                </Text>
              </Box>
            </TouchableOpacity>
          </Box>
        </Box>

        {/* Milestone Roadmap & Medical Checklist (Our Added Value!) */}
        {!isPausedLoss && (
          <Box paddingHorizontal="m" marginTop="l">
            <Box flexDirection="row" alignItems="center" justifyContent="space-between" marginBottom="s">
              <Box>
                <Text variant="h3" color="textPrimary" weight="bold">
                  Prenatal Milestones & Checkups
                </Text>
                <Text variant="caption" color="textMuted">
                  General prenatal checkup timeline — confirm your schedule with your provider
                </Text>
              </Box>
            </Box>

            {PRENATAL_MILESTONES.map((item) => {
              const isCompleted = currentWeek > item.endWeek;
              const isCurrent = currentWeek >= item.startWeek && currentWeek <= item.endWeek;

              return (
                <Box
                  key={item.id}
                  backgroundColor="surfaceElevated"
                  borderRadius="m"
                  padding="m"
                  marginBottom="s"
                  borderWidth={1}
                  borderColor={isCurrent ? 'primary' : 'border'}
                  style={{
                    borderLeftWidth: 4,
                    borderLeftColor: isCompleted
                      ? theme.colors.success
                      : isCurrent
                      ? theme.colors.primary
                      : theme.colors.border,
                  }}
                >
                  <Box flexDirection="row" alignItems="center" justifyContent="space-between" marginBottom="xs">
                    <Box flexDirection="row" alignItems="center" flex={1} marginRight="s">
                      {isCompleted ? (
                        <CheckCircleIcon size={18} color={theme.colors.success} weight="fill" style={{ marginRight: 6 }} />
                      ) : isCurrent ? (
                        <ClockIcon size={18} color={theme.colors.primary} weight="bold" style={{ marginRight: 6 }} />
                      ) : (
                        <CircleIcon size={18} color={theme.colors.textMuted} style={{ marginRight: 6 }} />
                      )}
                      <Text
                        variant="body"
                        weight="semibold"
                        color={isCompleted ? 'textSecondary' : 'textPrimary'}
                        style={{ flexShrink: 1 }}
                      >
                        {item.title}
                      </Text>
                    </Box>

                    <Box
                      backgroundColor={
                        isCompleted
                          ? 'successSoft'
                          : isCurrent
                          ? 'primaryLight'
                          : 'inputBackground'
                      }
                      paddingHorizontal="xs"
                      paddingVertical="xs"
                      borderRadius="s"
                    >
                      <Text
                        variant="micro"
                        weight="bold"
                        style={{
                          color: isCompleted
                            ? theme.colors.success
                            : isCurrent
                            ? theme.colors.primaryDark
                            : theme.colors.textMuted,
                        }}
                      >
                        {isCompleted ? 'Completed' : isCurrent ? 'CURRENT' : item.recommendedWeek}
                      </Text>
                    </Box>
                  </Box>

                  <Text variant="caption" color="textMuted" marginLeft="l">
                    {item.description}
                  </Text>
                </Box>
              );
            })}
          </Box>
        )}
      </ScrollView>
    </Box>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    borderRadius: 20,
    padding: 20,
    shadowColor: appTheme.colors.shadow,
    shadowOpacity: 0.15,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 3,
  },
  calendarCard: {
    shadowColor: appTheme.colors.shadow,
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 10,
    elevation: 2,
  },
  navButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: appTheme.colors.warmSurfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekHeaderRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  weekHeaderCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  weeksContainer: {
    gap: 4,
  },
  weekRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dayCell: {
    flex: 1,
    height: 48,
    marginHorizontal: 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  dayCellEmpty: {
    flex: 1,
    height: 48,
    marginHorizontal: 2,
  },
  dayNumber: {
    ...TYPE_SCALE.caption,
  },
  weekLabel: {
    ...TYPE_SCALE.micro,
    fontFamily: FONT_FAMILIES.bold,
  },
  todayIndicator: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 2,
  },
  activityDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 2,
  },
  inspectorCard: {
    shadowColor: appTheme.colors.shadow,
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 10,
    elevation: 2,
  },
});
