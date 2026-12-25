import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Switch, TextInput, useWindowDimensions, AppState, Linking } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@shopify/restyle';
import {
  BellIcon,
  BellSlashIcon,
  CaretDownIcon,
  CaretUpIcon,
  CheckIcon,
  ClockIcon,
  CrownIcon,
  NotePencilIcon,
  SparkleIcon,
  TrashIcon,
} from 'phosphor-react-native';
import { Screen } from '@/components/layout/Screen';
import { ModalHeader } from '@/components/layout/ModalHeader';
import { Box, Text, Card } from '@/theme/restyleComponents';
import { Button } from '@/components/ui/Button';
import { FeatureIcon } from '@/components/ui/FeatureIcon';
import { FEATURES } from '@/theme/features';
import { Touchable } from '@/components/primitives/Touchable';
import { useAuthStore } from '@/stores/authStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { usePregnancyWeek } from '@/hooks/usePregnancyWeek';
import { invokeFunction } from '@/config/supabase';
import { hasNotificationPermission, requestNotificationPermission } from '@/config/notifications';
import {
  DEFAULT_PREFERENCES,
  reminderService,
} from '@/features/notifications/services/reminderService';
import {
  type HabitTrendSummary,
} from '@/features/notifications/services/habitTrendAnalyzer';
import {
  type HabitProposal,
  type NotificationPreferences,
  type Reminder,
} from '@/types/database';
import { type Theme } from '@/theme/theme';
import { FONT_FAMILIES, TYPE_SCALE } from '@/theme/typography';

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const DEFAULT_VITAMINS = [
  { id: 'prenatal', label: 'Prenatal' },
  { id: 'folic_acid', label: 'Folic Acid' },
  { id: 'iron', label: 'Iron' },
  { id: 'dha', label: 'DHA' },
];
const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const INTERVAL_OPTIONS = [60, 90, 120, 180];
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);
const PICKER_ITEM_HEIGHT = 40;
const PICKER_VISIBLE_HEIGHT = 160;

function parseTimeParts(value: string): { hours: number; minutes: number } {
  if (TIME_PATTERN.test(value)) {
    const [hours, minutes] = value.split(':').map(Number);
    return { hours, minutes };
  }
  return { hours: 9, minutes: 0 };
}

function padTwo(value: number) {
  return String(value).padStart(2, '0');
}

function InlineTimePicker({
  label,
  value,
  onChange,
  onDone,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  onDone: () => void;
}) {
  const { hours, minutes } = parseTimeParts(value);
  const hourScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const minuteScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      hourScrollRef.current?.scrollTo({
        y: Math.max(0, hours * PICKER_ITEM_HEIGHT - (PICKER_VISIBLE_HEIGHT - PICKER_ITEM_HEIGHT) / 2),
        animated: false,
      });
      minuteScrollRef.current?.scrollTo({
        y: Math.max(0, minutes * PICKER_ITEM_HEIGHT - (PICKER_VISIBLE_HEIGHT - PICKER_ITEM_HEIGHT) / 2),
        animated: false,
      });
    }, 50);
    return () => clearTimeout(timer);
    // Scroll only when the picker mounts so tapping a row doesn't jump the list unexpectedly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Box
      testID={`${label} picker`}
      marginTop="s"
      borderWidth={1}
      borderColor="border"
      borderRadius="m"
      backgroundColor="surfaceElevated"
      overflow="hidden"
    >
      <Box
        flexDirection="row"
        alignItems="center"
        justifyContent="center"
        paddingHorizontal="s"
        paddingTop="s"
      >
        <Box flex={1} alignItems="center">
          <Text variant="micro" color="textMuted" weight="semibold" marginBottom="xs">
            HOUR
          </Text>
          <ScrollView
            ref={hourScrollRef}
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
            style={{ width: '100%', height: PICKER_VISIBLE_HEIGHT }}
            contentContainerStyle={{ paddingVertical: 4 }}
          >
            {HOURS.map((hour) => {
              const selected = hour === hours;
              return (
                <Touchable
                  key={hour}
                  onPress={() => onChange(`${padTwo(hour)}:${padTwo(minutes)}`)}
                  accessibilityRole="button"
                  accessibilityLabel={`${label} hour ${padTwo(hour)}`}
                  accessibilityState={{ selected }}
                >
                  <Box
                    height={PICKER_ITEM_HEIGHT}
                    borderRadius="s"
                    marginHorizontal="xs"
                    alignItems="center"
                    justifyContent="center"
                    backgroundColor={selected ? 'primaryLight' : 'transparent'}
                  >
                    <Text
                      variant="bodySmall"
                      weight={selected ? 'bold' : 'regular'}
                      color={selected ? 'primaryDark' : 'textPrimary'}
                    >
                      {padTwo(hour)}
                    </Text>
                  </Box>
                </Touchable>
              );
            })}
          </ScrollView>
        </Box>

        <Text variant="h3" color="textSecondary" marginHorizontal="xs" style={{ marginTop: 18 }}>
          :
        </Text>

        <Box flex={1} alignItems="center">
          <Text variant="micro" color="textMuted" weight="semibold" marginBottom="xs">
            MINUTE
          </Text>
          <ScrollView
            ref={minuteScrollRef}
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
            style={{ width: '100%', height: PICKER_VISIBLE_HEIGHT }}
            contentContainerStyle={{ paddingVertical: 4 }}
          >
            {MINUTES.map((minute) => {
              const selected = minute === minutes;
              return (
                <Touchable
                  key={minute}
                  onPress={() => onChange(`${padTwo(hours)}:${padTwo(minute)}`)}
                  accessibilityRole="button"
                  accessibilityLabel={`${label} minute ${padTwo(minute)}`}
                  accessibilityState={{ selected }}
                >
                  <Box
                    height={PICKER_ITEM_HEIGHT}
                    borderRadius="s"
                    marginHorizontal="xs"
                    alignItems="center"
                    justifyContent="center"
                    backgroundColor={selected ? 'primaryLight' : 'transparent'}
                  >
                    <Text
                      variant="bodySmall"
                      weight={selected ? 'bold' : 'regular'}
                      color={selected ? 'primaryDark' : 'textPrimary'}
                    >
                      {padTwo(minute)}
                    </Text>
                  </Box>
                </Touchable>
              );
            })}
          </ScrollView>
        </Box>
      </Box>

      <Box
        borderTopWidth={1}
        borderTopColor="border"
        flexDirection="row"
        justifyContent="space-between"
        alignItems="center"
        paddingHorizontal="m"
      >
        <Text variant="caption" color="textMuted" weight="medium">
          Selected: <Text variant="caption" color="textPrimary" weight="bold">{padTwo(hours)}:{padTwo(minutes)}</Text>
        </Text>
        <Touchable
          onPress={onDone}
          accessibilityRole="button"
          accessibilityLabel={`Done selecting ${label}`}
        >
          <Box minHeight={44} justifyContent="center" paddingLeft="m">
            <Text variant="label" color="primary">Done</Text>
          </Box>
        </Touchable>
      </Box>
    </Box>
  );
}

function TimeField({
  label,
  value,
  onChangeText,
  numeric = false,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  numeric?: boolean;
}) {
  const theme = useTheme<Theme>();
  const [showPicker, setShowPicker] = useState(false);

  return (
    <Box flex={1}>
      <Text variant="caption" color="textMuted" marginBottom="xs">
        {label}
      </Text>
      {numeric ? (
        <Box
          borderWidth={1}
          borderColor={value.trim() ? 'border' : 'error'}
          borderRadius="m"
          paddingHorizontal="m"
          backgroundColor="warmSurfaceSoft"
        >
          <TextInput
            style={{ ...TYPE_SCALE.bodyCompact, fontFamily: FONT_FAMILIES.medium, color: theme.colors.textPrimary, paddingVertical: 10 }}
            value={value}
            onChangeText={onChangeText}
            placeholder="2000"
            placeholderTextColor={theme.colors.textMuted}
            keyboardType="number-pad"
            maxLength={4}
            accessibilityLabel={label}
          />
        </Box>
      ) : (
        <>
          <Touchable
            onPress={() => setShowPicker((current) => !current)}
            testID={`${label} field`}
            accessibilityRole="button"
            accessibilityLabel={`Select ${label}`}
            accessibilityValue={{ text: value }}
            accessibilityState={{ expanded: showPicker }}
          >
            <Box
              minHeight={48}
              borderWidth={1}
              borderColor={showPicker ? 'primary' : 'border'}
              borderRadius="m"
              paddingHorizontal="m"
              backgroundColor="warmSurfaceSoft"
              flexDirection="row"
              alignItems="center"
            >
              <ClockIcon size={18} color={theme.colors.primary} />
              <Text variant="bodySmall" color="textPrimary" flex={1} marginLeft="s" weight="semibold">
                {value}
              </Text>
              {showPicker ? (
                <CaretUpIcon size={16} color={theme.colors.textSecondary} />
              ) : (
                <CaretDownIcon size={16} color={theme.colors.textSecondary} />
              )}
            </Box>
          </Touchable>
          {showPicker && (
            <InlineTimePicker
              label={label}
              value={value}
              onChange={onChangeText}
              onDone={() => setShowPicker(false)}
            />
          )}
        </>
      )}
    </Box>
  );
}

function ToggleRow({
  label,
  value,
  onValueChange,
}: {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}) {
  const theme = useTheme<Theme>();
  return (
    <Box flexDirection="row" alignItems="center" justifyContent="space-between" paddingVertical="s">
      <Text variant="bodySmall" color="textPrimary" flex={1} marginRight="m">
        {label}
      </Text>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ true: theme.colors.primary, false: theme.colors.switchTrackOff }}
        thumbColor={theme.colors.white}
        accessibilityLabel={label}
      />
    </Box>
  );
}

function ReminderRow({
  reminder,
  editingTime,
  onChangeTime,
  onToggle,
  onSaveTime,
  onDelete,
}: {
  reminder: Reminder;
  editingTime: string;
  onChangeTime: (value: string) => void;
  onToggle: (active: boolean) => void;
  onSaveTime: () => void;
  onDelete: () => void;
}) {
  const theme = useTheme<Theme>();
  return (
    <Box marginTop="s" paddingTop="s" borderTopWidth={1} borderColor="border">
      <Box flexDirection="row" alignItems="center">
        <Box flex={1} marginRight="s">
          <Text variant="label" color="textPrimary">
            {reminder.title}
          </Text>
          <Text variant="caption" color="textMuted" marginTop="xs">
            {reminder.schedule_kind === 'interval'
              ? `Every ${reminder.interval_minutes ?? 120} min from ${reminder.time_of_day ?? '09:00'}`
              : reminder.days_of_week?.length
                ? `${reminder.time_of_day ?? '—'} · ${reminder.days_of_week.map((day) => DAY_LABELS[day]).join(' ')}`
                : `Daily at ${reminder.time_of_day ?? '—'}`}
          </Text>
        </Box>
        <Switch
          value={reminder.is_active}
          onValueChange={onToggle}
          trackColor={{ true: theme.colors.primary, false: theme.colors.switchTrackOff }}
          thumbColor={theme.colors.white}
          accessibilityLabel={`Enable ${reminder.title}`}
        />
      </Box>

      <Box marginTop="s">
        <TimeField
          label="Time"
          value={editingTime}
          onChangeText={onChangeTime}
        />
        <Box flexDirection="row" justifyContent="flex-end" gap="s" marginTop="s">
          <Touchable
            onPress={onSaveTime}
            activeScale={0.9}
            accessibilityRole="button"
            accessibilityLabel={`Save ${reminder.title} time`}
          >
            <Box backgroundColor="successSoft" borderRadius="m" padding="m">
              <CheckIcon size={18} color={theme.colors.success} weight="bold" />
            </Box>
          </Touchable>
          <Touchable
            onPress={onDelete}
            activeScale={0.9}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${reminder.title}`}
          >
            <Box backgroundColor="errorSoft" borderRadius="m" padding="m">
              <TrashIcon size={18} color={theme.colors.error} />
            </Box>
          </Touchable>
        </Box>
      </Box>
    </Box>
  );
}

/** Error codes of the habit-advisor function that need their own words. */
const REVIEW_ERRORS: Record<string, string> = {
  cooldown: 'You already had a review in the last 7 days. Come back next week for new suggestions.',
  pro_required: 'The weekly review is part of Nurture+ Pro.',
};

export default function RemindersScreen() {
  const theme = useTheme<Theme>();
  const { width } = useWindowDimensions();
  const userId = useAuthStore((s) => s.user?.id);
  const isPremium = useSubscriptionStore((s) => s.isPremium);
  const customVitamins = useTrackingStore((s) => s.customVitamins);
  const { currentWeek, isPausedLoss } = usePregnancyWeek();

  const [preferences, setPreferences] = useState<NotificationPreferences>(DEFAULT_PREFERENCES);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [proposals, setProposals] = useState<HabitProposal[]>([]);
  const [summary, setSummary] = useState<HabitTrendSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [quietStart, setQuietStart] = useState('22:00');
  const [quietEnd, setQuietEnd] = useState('08:00');
  const [waterGoal, setWaterGoal] = useState('2000');
  const [calorieGoal, setCalorieGoal] = useState('2200');
  const [editingTimes, setEditingTimes] = useState<Record<string, string>>({});

  const [newVitamin, setNewVitamin] = useState('prenatal');
  const [newVitaminTime, setNewVitaminTime] = useState('08:00');
  const [newVitaminDays, setNewVitaminDays] = useState<number[]>(ALL_DAYS);
  const [newHydrationTime, setNewHydrationTime] = useState('09:00');
  const [newHydrationInterval, setNewHydrationInterval] = useState(120);

  const vitaminOptions = [
    ...DEFAULT_VITAMINS,
    ...customVitamins.map((vitamin) => ({ id: vitamin.id, label: vitamin.name })),
  ];

  const applyPreferences = useCallback((next: NotificationPreferences) => {
    setPreferences(next);
    setQuietStart(next.quiet_hours_start);
    setQuietEnd(next.quiet_hours_end);
    setWaterGoal(String(next.daily_water_goal_ml));
    setCalorieGoal(String(next.daily_calorie_goal));
  }, []);

  const refresh = useCallback(async () => {
    if (!userId) return;
    const dashboard = await reminderService.loadDashboard(userId);
    applyPreferences(dashboard.preferences);
    setReminders(dashboard.reminders);
    setProposals(dashboard.proposals);
    setSummary(dashboard.summary);
    setEditingTimes(
      Object.fromEntries(
        dashboard.reminders.map((reminder) => [reminder.id, reminder.time_of_day ?? '09:00'])
      )
    );
  }, [applyPreferences, userId]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      await refresh();
      setPermissionGranted(await hasNotificationPermission());
    } catch (error) {
      console.warn('[Reminders] load failed', error);
      // The switches must stay hidden: they would show defaults, and touching one would save those defaults.
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [refresh]);

  useEffect(() => {
    load();
  }, [load]);

  // The permission can change in the phone's settings while this screen is open.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') hasNotificationPermission().then(setPermissionGranted).catch(() => {});
    });
    return () => subscription.remove();
  }, []);

  const savePreferences = async (patch: Partial<NotificationPreferences>) => {
    if (!userId) return;
    setSaving(true);
    try {
      const next = await reminderService.updatePreferences(userId, { ...preferences, ...patch });
      applyPreferences(next);
      await reminderService.syncNotificationsForUser(userId);
    } catch (error) {
      console.warn('[Reminders] save failed', error);
      Alert.alert('Not saved', 'Could not save your reminder preferences. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleMasterToggle = async (enabled: boolean) => {
    if (enabled && !permissionGranted) {
      const granted = await requestNotificationPermission();
      setPermissionGranted(granted);
      if (!granted) {
        Alert.alert('Notifications are off', 'Allow notifications for NurtureAI in your phone settings.', [
          { text: 'Not Now', style: 'cancel' },
          { text: 'Open Settings', onPress: () => Linking.openSettings() },
        ]);
        return;
      }
    }
    await savePreferences({ notifications_enabled: enabled });
  };

  const saveSchedulePreferences = async () => {
    if (!TIME_PATTERN.test(quietStart) || !TIME_PATTERN.test(quietEnd)) {
      Alert.alert('Check quiet hours', 'Use a 24-hour time such as 22:00.');
      return;
    }
    const water = Number(waterGoal);
    const calories = Number(calorieGoal);
    if (!Number.isFinite(water) || water < 500 || water > 6000) {
      Alert.alert('Check your water goal', 'Choose between 500 and 6000 ml.');
      return;
    }
    if (!Number.isFinite(calories) || calories < 1000 || calories > 5000) {
      Alert.alert('Check your calorie goal', 'Choose between 1000 and 5000 kcal.');
      return;
    }
    await savePreferences({
      quiet_hours_start: quietStart,
      quiet_hours_end: quietEnd,
      daily_water_goal_ml: Math.round(water),
      daily_calorie_goal: Math.round(calories),
    });
  };

  const saveReminder = async (input: Parameters<typeof reminderService.createReminder>[1]) => {
    if (!userId) return;
    try {
      await reminderService.createReminder(userId, input);
      await refresh();
      await reminderService.syncNotificationsForUser(userId);
    } catch (error) {
      console.warn('[Reminders] create failed', error);
      Alert.alert('Not saved', 'Could not create this reminder. Try again.');
    }
  };

  const handleAddVitamin = async () => {
    if (!TIME_PATTERN.test(newVitaminTime) || !newVitaminDays.length) {
      Alert.alert('Check the reminder', 'Pick a valid time and at least one day.');
      return;
    }
    const vitamin = vitaminOptions.find((option) => option.id === newVitamin);
    await saveReminder({
      title: vitamin?.label ?? 'Vitamin',
      body: null,
      reminder_type: 'medication',
      schedule_kind: newVitaminDays.length === 7 ? 'daily' : 'weekdays',
      time_of_day: newVitaminTime,
      days_of_week: newVitaminDays.length === 7 ? null : newVitaminDays,
      target_key: newVitamin,
    });
  };

  const handleAddHydration = async () => {
    if (!TIME_PATTERN.test(newHydrationTime)) {
      Alert.alert('Check the time', 'Use a 24-hour time such as 09:00.');
      return;
    }
    await saveReminder({
      title: 'Hydration nudge',
      body: null,
      reminder_type: 'hydration',
      schedule_kind: 'interval',
      time_of_day: newHydrationTime,
      interval_minutes: newHydrationInterval,
      target_key: 'hydration',
    });
  };

  const handleToggleReminder = async (reminder: Reminder, active: boolean) => {
    if (!userId) return;
    try {
      await reminderService.updateReminder(reminder.id, { is_active: active });
      await refresh();
      await reminderService.syncNotificationsForUser(userId);
    } catch (error) {
      console.warn('[Reminders] toggle failed', error);
      Alert.alert('Not saved', 'Could not update this reminder.');
    }
  };

  const handleSaveTime = async (reminder: Reminder) => {
    const value = editingTimes[reminder.id];
    if (!userId || !TIME_PATTERN.test(value)) {
      Alert.alert('Check the time', 'Use a 24-hour time such as 08:00.');
      return;
    }
    try {
      await reminderService.updateReminder(reminder.id, { time_of_day: value });
      await refresh();
      await reminderService.syncNotificationsForUser(userId);
    } catch (error) {
      console.warn('[Reminders] time update failed', error);
      Alert.alert('Not saved', 'Could not update the reminder time.');
    }
  };

  const handleDeleteReminder = (reminder: Reminder) => {
    Alert.alert('Delete reminder', `Remove "${reminder.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (!userId) return;
          try {
            await reminderService.deleteReminder(reminder.id);
            await refresh();
            await reminderService.syncNotificationsForUser(userId);
          } catch (error) {
            console.warn('[Reminders] delete failed', error);
            Alert.alert('Not deleted', 'Could not delete this reminder.');
          }
        },
      },
    ]);
  };

  const handleApplyProposal = async (proposal: HabitProposal) => {
    if (!userId) return;
    try {
      await reminderService.applyProposal(userId, proposal);
      await refresh();
      await reminderService.syncNotificationsForUser(userId);
    } catch (error) {
      console.warn('[Reminders] apply proposal failed', error);
      Alert.alert('Not applied', 'Could not apply this suggestion.');
    }
  };

  const handleDismissProposal = async (proposal: HabitProposal) => {
    if (!userId) return;
    try {
      await reminderService.dismissProposal(userId, proposal.id);
      setProposals((current) => current.filter((item) => item.id !== proposal.id));
    } catch (error) {
      console.warn('[Reminders] dismiss proposal failed', error);
    }
  };

  const handleWeeklyReview = async () => {
    if (!userId || !summary) return;
    setSaving(true);
    try {
      const result = await invokeFunction<{ summary: string }>('habit-advisor', {
        trend_summary: summary,
        active_reminders: reminders
          .filter((reminder) => reminder.is_active)
          .map((reminder) => ({
            id: reminder.id,
            title: reminder.title,
            reminder_type: reminder.reminder_type,
            time_of_day: reminder.time_of_day,
            days_of_week: reminder.days_of_week,
            interval_minutes: reminder.interval_minutes,
          })),
        pregnancy_week: isPausedLoss ? null : currentWeek,
      });
      await refresh();
      Alert.alert('Weekly review', result.summary);
    } catch (error: any) {
      console.warn('[Reminders] weekly review failed', error);
      Alert.alert('Review unavailable', REVIEW_ERRORS[error?.message] ?? 'Your review could not be created. Try again in a moment.');
    } finally {
      setSaving(false);
    }
  };

  const medicationReminders = reminders.filter((reminder) => reminder.reminder_type === 'medication');
  const hydrationReminders = reminders.filter((reminder) => reminder.reminder_type === 'hydration');

  return (
    <Screen
      padded={false}
      safeTop={false}
      safeHorizontal={false}
      backgroundColor="mainBackground"
      style={{ width: '100%' }}
    >
      <ModalHeader
        title="Your Gentle Routine"
        subtitle="Reminders, quiet hours and habits, all in one place"
        icon={BellIcon}
        iconBackgroundColor="primaryLight"
        onClose={() => router.back()}
        closeLabel="Close reminders"
      />

      {loading ? (
        <Box flex={1} alignItems="center" justifyContent="center">
          <ActivityIndicator color={theme.colors.primary} />
        </Box>
      ) : loadFailed ? (
        <Box flex={1} alignItems="center" justifyContent="center" padding="l">
          <Text variant="body" textAlign="center" marginBottom="m">
            Your reminders could not be loaded. Check your connection and try again.
          </Text>
          <Button title="Try Again" onPress={load} variant="outline" size="sm" />
        </Box>
      ) : (
        <Box padding="m" gap="m" width="100%">
              {(!preferences.notifications_enabled || !permissionGranted) && (
                <Card
                  variant="elevated"
                  marginBottom="m"
                  style={{ borderRadius: 20 }}
                >
                  <Box flexDirection="row" alignItems="center" marginBottom="s">
                    <Box
                      width={36}
                      height={36}
                      borderRadius="full"
                      backgroundColor="primaryLight"
                      alignItems="center"
                      justifyContent="center"
                      marginRight="s"
                    >
                      <BellSlashIcon size={18} color={theme.colors.primary} />
                    </Box>
                    <Box flex={1}>
                      <Text variant="h3">Gentle reminders, on your terms</Text>
                      <Text variant="caption" color="textMuted">
                        {permissionGranted
                          ? 'Notifications are paused. Turn them on below.'
                          : preferences.notifications_enabled
                            ? 'This phone is blocking notifications, so your reminders cannot reach you.'
                            : 'Allow notifications so reminders can reach you.'}
                      </Text>
                    </Box>
                  </Box>
                  <Button
                    title="Enable Notifications"
                    onPress={() => handleMasterToggle(true)}
                    loading={saving}
                    size="sm"
                  />
                </Card>
              )}

              <Card variant="elevated" marginBottom="m" style={{ borderRadius: 20 }}>
                <Text variant="h3" marginBottom="xs">Your Notification Rhythm</Text>
                <Text variant="caption" color="textMuted" marginBottom="s">
                  Choose what you’d like to hear about and when you’d like some quiet. Your choices are saved to your account, and this phone schedules the reminders itself.
                </Text>
                <ToggleRow
                  label="Reminders enabled"
                  value={preferences.notifications_enabled}
                  onValueChange={handleMasterToggle}
                />
                <ToggleRow
                  label="Pill & vitamin reminders"
                  value={preferences.pills_enabled}
                  onValueChange={(value) => savePreferences({ pills_enabled: value })}
                />
                <ToggleRow
                  label="Hydration nudges"
                  value={preferences.hydration_enabled}
                  onValueChange={(value) => savePreferences({ hydration_enabled: value })}
                />

                <Box marginTop="m">
                  <Text variant="label" color="textPrimary">Quiet hours</Text>
                  <Text variant="caption" color="textMuted" marginTop="xs">
                    Pause every reminder between these times. Tap a time to choose it.
                  </Text>
                  <Box flexDirection={width >= 600 ? 'row' : 'column'} gap="s" marginTop="s">
                    <TimeField label="Quiet hours start" value={quietStart} onChangeText={setQuietStart} />
                    <TimeField label="Quiet hours end" value={quietEnd} onChangeText={setQuietEnd} />
                  </Box>
                </Box>
                <Box flexDirection="row" gap="s" marginTop="s">
                  <TimeField label="Daily water (ml)" value={waterGoal} onChangeText={setWaterGoal} numeric />
                  <TimeField label="Daily calories" value={calorieGoal} onChangeText={setCalorieGoal} numeric />
                </Box>
                <Box marginTop="m">
                  <Button
                    title="Save Preferences"
                    onPress={saveSchedulePreferences}
                    loading={saving}
                    size="sm"
                    variant="outline"
                  />
                </Box>
              </Card>

              <Card variant="elevated" marginBottom="m" style={{ borderRadius: 20 }}>
                <Box flexDirection="row" alignItems="center" marginBottom="s">
                  <FeatureIcon feature="vitamins" />
                  <Box flex={1} marginLeft="s">
                    <Text variant="h3">Pill & Vitamin Reminders</Text>
                    <Text variant="caption" color="textMuted">
                      One reminder per supplement, with days of the week.
                    </Text>
                  </Box>
                </Box>

                <Box flexDirection="row" flexWrap="wrap" gap="xs" marginBottom="s">
                  {vitaminOptions.map((option) => {
                    const selected = newVitamin === option.id;
                    return (
                      <Touchable
                        key={option.id}
                        onPress={() => setNewVitamin(option.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`Choose ${option.label}`}
                      >
                        <Box
                          paddingHorizontal="m"
                          paddingVertical="xs"
                          borderRadius="full"
                          borderWidth={1}
                          borderColor={selected ? FEATURES.vitamins.color : 'border'}
                          backgroundColor={selected ? FEATURES.vitamins.soft : 'warmSurfaceSoft'}
                        >
                          <Text
                            variant="caption"
                            color={selected ? 'textPrimary' : 'textSecondary'}
                            weight={selected ? 'bold' : 'medium'}
                          >
                            {option.label}
                          </Text>
                        </Box>
                      </Touchable>
                    );
                  })}
                </Box>

                <Box flexDirection="row" gap="xs" marginBottom="s">
                  {DAY_LABELS.map((label, day) => {
                    const selected = newVitaminDays.includes(day);
                    return (
                      <Touchable
                        key={`${label}-${day}`}
                        onPress={() =>
                          setNewVitaminDays((current) =>
                            current.includes(day)
                              ? current.filter((item) => item !== day)
                              : [...current, day].sort((a, b) => a - b)
                          )
                        }
                        accessibilityRole="button"
                        accessibilityLabel={`Toggle day ${day}`}
                      >
                        <Box
                          width={32}
                          height={32}
                          borderRadius="full"
                          alignItems="center"
                          justifyContent="center"
                          backgroundColor={selected ? FEATURES.vitamins.color : 'warmSurfaceSoft'}
                          borderWidth={1}
                          borderColor="border"
                        >
                          <Text
                            variant="caption"
                            color={selected ? 'textInverse' : 'textSecondary'}
                            weight="bold"
                          >
                            {label}
                          </Text>
                        </Box>
                      </Touchable>
                    );
                  })}
                </Box>

                <Box gap="s">
                  <TimeField label="Reminder time" value={newVitaminTime} onChangeText={setNewVitaminTime} />
                  <Button title="Add" onPress={handleAddVitamin} size="sm" variant="primary" />
                </Box>

                {medicationReminders.map((reminder) => (
                  <ReminderRow
                    key={reminder.id}
                    reminder={reminder}
                    editingTime={editingTimes[reminder.id] ?? reminder.time_of_day ?? '09:00'}
                    onChangeTime={(value) =>
                      setEditingTimes((current) => ({ ...current, [reminder.id]: value }))
                    }
                    onToggle={(value) => handleToggleReminder(reminder, value)}
                    onSaveTime={() => handleSaveTime(reminder)}
                    onDelete={() => handleDeleteReminder(reminder)}
                  />
                ))}
              </Card>

              <Card variant="elevated" marginBottom="m" style={{ borderRadius: 20 }}>
                <Box flexDirection="row" alignItems="center" marginBottom="s">
                  <FeatureIcon feature="water" />
                  <Box flex={1} marginLeft="s">
                    <Text variant="h3">Hydration Nudges</Text>
                    <Text variant="caption" color="textMuted">
                      Repeats until your quiet hours start.
                    </Text>
                  </Box>
                </Box>

                <Box flexDirection="row" flexWrap="wrap" gap="xs" marginBottom="s">
                  {INTERVAL_OPTIONS.map((minutes) => {
                    const selected = newHydrationInterval === minutes;
                    return (
                      <Touchable
                        key={minutes}
                        onPress={() => setNewHydrationInterval(minutes)}
                        accessibilityRole="button"
                        accessibilityLabel={`Every ${minutes} minutes`}
                      >
                        <Box
                          paddingHorizontal="m"
                          paddingVertical="xs"
                          borderRadius="full"
                          borderWidth={1}
                          borderColor={selected ? FEATURES.water.color : 'border'}
                          backgroundColor={selected ? FEATURES.water.soft : 'warmSurfaceSoft'}
                        >
                          <Text
                            variant="caption"
                            color={selected ? 'textPrimary' : 'textSecondary'}
                            weight={selected ? 'bold' : 'medium'}
                          >
                            Every {minutes} min
                          </Text>
                        </Box>
                      </Touchable>
                    );
                  })}
                </Box>

                <Box gap="s">
                  <TimeField label="Start time" value={newHydrationTime} onChangeText={setNewHydrationTime} />
                  <Button title="Add" onPress={handleAddHydration} size="sm" variant="primary" />
                </Box>

                {hydrationReminders.map((reminder) => (
                  <ReminderRow
                    key={reminder.id}
                    reminder={reminder}
                    editingTime={editingTimes[reminder.id] ?? reminder.time_of_day ?? '09:00'}
                    onChangeTime={(value) =>
                      setEditingTimes((current) => ({ ...current, [reminder.id]: value }))
                    }
                    onToggle={(value) => handleToggleReminder(reminder, value)}
                    onSaveTime={() => handleSaveTime(reminder)}
                    onDelete={() => handleDeleteReminder(reminder)}
                  />
                ))}
              </Card>

              <Card variant="elevated" marginBottom="m" style={{ borderRadius: 20 }}>
                <Box flexDirection="row" alignItems="center" marginBottom="m">
                  <Box
                    width={34}
                    height={34}
                    borderRadius="full"
                    backgroundColor="primaryLight"
                    alignItems="center"
                    justifyContent="center"
                    marginRight="s"
                  >
                    <SparkleIcon size={18} color={theme.colors.primary} weight="fill" />
                  </Box>
                  <Box flex={1}>
                    <Text variant="h3">Smart Insights</Text>
                    <Text variant="caption" color="textMuted">
                      Calculated on your last {summary?.window_days ?? 14} days, no AI needed.
                    </Text>
                  </Box>
                </Box>

                {summary ? (
                  <Box gap="s">
                    <Box flexDirection="row" gap="s">
                      <Box flex={1} backgroundColor="warmSurfaceSoft" borderRadius="m" padding="m">
                        <Text variant="caption" color="textMuted">Average water</Text>
                        <Text variant="h3" marginTop="xs">
                          {summary.hydration.avg_ml}
                          <Text variant="caption" color="textMuted"> ml/day</Text>
                        </Text>
                      </Box>
                      <Box flex={1} backgroundColor="warmSurfaceSoft" borderRadius="m" padding="m">
                        <Text variant="caption" color="textMuted">Goal reached</Text>
                        <Text variant="h3" marginTop="xs">
                          {Math.round(summary.hydration.goal_hit_rate * 100)}%
                        </Text>
                      </Box>
                    </Box>
                    <Box flexDirection="row" gap="s">
                      <Box flex={1} backgroundColor="warmSurfaceSoft" borderRadius="m" padding="m">
                        <Text variant="caption" color="textMuted">Current streak</Text>
                        <Text variant="h3" marginTop="xs">{summary.hydration.current_streak} days</Text>
                      </Box>
                      <Box flex={1} backgroundColor="warmSurfaceSoft" borderRadius="m" padding="m">
                        <Text variant="caption" color="textMuted">Lowest intake</Text>
                        <Text variant="h3" marginTop="xs" style={{ textTransform: 'capitalize' }}>
                          {summary.hydration.weakest_window}
                        </Text>
                      </Box>
                    </Box>
                    {summary.vitamins.length > 0 && (
                      <Box backgroundColor="warmSurfaceSoft" borderRadius="m" padding="m">
                        <Text variant="caption" color="textMuted" marginBottom="xs">Vitamin consistency</Text>
                        {summary.vitamins.slice(0, 4).map((vitamin) => (
                          <Box key={vitamin.name} flexDirection="row" justifyContent="space-between" marginTop="xs">
                            <Text variant="bodySmall" color="textPrimary" flex={1} marginRight="s">
                              {vitamin.name}
                            </Text>
                            <Text variant="caption" color="textSecondary">
                              {Math.round(vitamin.adherence_rate * 100)}% · usually {vitamin.median_time ?? '—'}
                            </Text>
                          </Box>
                        ))}
                      </Box>
                    )}
                    {!summary.hydration.tracked_days && (
                      <Text variant="bodySmall" color="textSecondary">
                        Log water and vitamins for a few days to unlock trend suggestions.
                      </Text>
                    )}
                  </Box>
                ) : (
                  <Text variant="bodySmall" color="textSecondary">
                    Log a few days of water and vitamins to see your trends.
                  </Text>
                )}
              </Card>

              <Card variant="elevated" marginBottom="l" style={{ borderRadius: 20 }}>
                <Box flexDirection="row" alignItems="center" marginBottom="s">
                  <Box
                    width={34}
                    height={34}
                    borderRadius="full"
                    backgroundColor="premiumSoft"
                    alignItems="center"
                    justifyContent="center"
                    marginRight="s"
                  >
                    <CrownIcon size={18} color={theme.colors.premium} weight="fill" />
                  </Box>
                  <Box flex={1}>
                    <Text variant="h3">Weekly AI Review</Text>
                    <Text variant="caption" color="textMuted">
                      Nurture+ Pro · once every 7 days
                    </Text>
                  </Box>
                </Box>

                {isPremium ? (
                  <>
                    <Text variant="bodySmall" color="textSecondary" marginBottom="s">
                      {summary?.needs_weekly_ai_review
                        ? 'Your week is ready. Your advisor receives a trend summary, your week and your active reminders, never raw logs.'
                        : 'You had a review in the last 7 days. Come back next week for new suggestions.'}
                    </Text>
                    <Button
                      title={summary?.needs_weekly_ai_review ? 'Run Weekly Review' : 'Review Available Next Week'}
                      onPress={handleWeeklyReview}
                      disabled={!summary?.needs_weekly_ai_review || saving}
                      loading={saving}
                      size="sm"
                    />
                  </>
                ) : (
                  <>
                    <Text variant="bodySmall" color="textSecondary" marginBottom="s">
                      Pro members get a personalized weekly habit review with up to 3 suggestions they can apply.
                    </Text>
                    <Button
                      title="Upgrade to Nurture+ Pro"
                      onPress={() => router.push('/(modals)/paywall')}
                      size="sm"
                    />
                  </>
                )}

                {proposals.length > 0 && (
                  <Box marginTop="m">
                    <Text variant="label" color="textPrimary" marginBottom="xs">
                      Suggestions for you
                    </Text>
                    {proposals.map((proposal) => (
                      <Box
                        key={proposal.id}
                        backgroundColor="warmSurfaceSoft"
                        borderRadius="m"
                        padding="m"
                        marginTop="s"
                        borderWidth={1}
                        borderColor="border"
                      >
                        <Box flexDirection="row" alignItems="center" marginBottom="xs">
                          <NotePencilIcon size={15} color={theme.colors.primary} />
                          <Text variant="label" marginLeft="xs" flex={1}>
                            {proposal.title}
                          </Text>
                        </Box>
                        <Text variant="bodySmall" color="textSecondary" marginBottom="s">
                          {proposal.summary}
                        </Text>
                        <Box flexDirection="row" gap="s">
                          <Box flex={1}>
                            <Button
                              title="Apply"
                              onPress={() => handleApplyProposal(proposal)}
                              size="sm"
                            />
                          </Box>
                          <Box flex={1}>
                            <Button
                              title="Dismiss"
                              onPress={() => handleDismissProposal(proposal)}
                              size="sm"
                              variant="ghost"
                            />
                          </Box>
                        </Box>
                      </Box>
                    ))}
                  </Box>
                )}

              </Card>
        </Box>
      )}
    </Screen>
  );
}
