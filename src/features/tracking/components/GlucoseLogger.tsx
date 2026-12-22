import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Keyboard, Modal, ScrollView, TextInput } from 'react-native';
import { useTheme } from '@shopify/restyle';
import { LinearGradient } from 'expo-linear-gradient';
import {
  BellRingingIcon,
  ClockIcon,
  SlidersHorizontalIcon,
  TestTubeIcon,
  TrashIcon,
  XCircleIcon,
} from 'phosphor-react-native';
import { Box, Card, Text } from '@/theme/restyleComponents';
import { Button } from '@/components/ui/Button';
import { CloseButton } from '@/components/layout/CloseButton';
import { Touchable } from '@/components/primitives/Touchable';
import { useAuthStore } from '@/stores/authStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { usePregnancyWeek } from '@/hooks/usePregnancyWeek';
import { authService } from '@/features/auth/services/authService';
import { trackingService } from '../services/trackingService';
import {
  cancelPostMealGlucoseTimer,
  schedulePostMealGlucoseTimer,
} from '@/features/notifications/services/notificationScheduler';
import {
  classifyGlucoseReading,
  formatGlucose,
  fromMgdl,
  getGlucoseContextLabel,
  GLUCOSE_CONTEXT_OPTIONS,
  resolveGlucoseTargets,
  toMgdl,
} from '@/utils/glucose';
import { formatLogTimestamp } from '@/utils/date';
import { type GlucoseContext, type GlucoseLog, type GlucoseUnit } from '@/types/database';
import { type Theme } from '@/theme/theme';
import { inputTextStyle } from '@/theme/typography';

function formatCountdown(msRemaining: number): string {
  const totalSec = Math.max(0, Math.ceil(msRemaining / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function GlucoseLogger() {
  const theme = useTheme<Theme>();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const { currentWeek } = usePregnancyWeek();
  const {
    glucoseLogs,
    mealLogs,
    activePostMealTimer,
    addGlucoseLog,
    removeGlucoseLog,
    setGlucoseLogs,
    setActivePostMealTimer,
  } = useTrackingStore();

  const unit: GlucoseUnit = user?.glucose_unit ?? 'mg/dL';
  const targets = useMemo(() => resolveGlucoseTargets(user?.glucose_targets), [user?.glucose_targets]);

  const [valueInput, setValueInput] = useState('');
  const [context, setContext] = useState<GlucoseContext>('post_1h');
  const [selectedMealId, setSelectedMealId] = useState<string | null>(null);
  const [carbsInput, setCarbsInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const [showTargetsModal, setShowTargetsModal] = useState(false);
  const [fastingMaxDraft, setFastingMaxDraft] = useState('');
  const [post1hMaxDraft, setPost1hMaxDraft] = useState('');
  const [post2hMaxDraft, setPost2hMaxDraft] = useState('');
  const [isSavingTargets, setIsSavingTargets] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    trackingService
      .listGlucoseLogs(user.id)
      .then((logs) => {
        if (active && logs.length > 0) setGlucoseLogs(logs);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id, setGlucoseLogs]);

  useEffect(() => {
    if (!activePostMealTimer) return;
    const interval = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [activePostMealTimer]);

  const todayMeals = useMemo(() => {
    const todayPrefix = new Date().toISOString().slice(0, 10);
    return mealLogs.filter((m) => m.logged_at?.slice(0, 10) === todayPrefix).slice(0, 6);
  }, [mealLogs]);

  const handleUnitSwitch = async (nextUnit: GlucoseUnit) => {
    if (!user?.id || nextUnit === unit) return;
    try {
      const updated = await authService.updateUserProfile(user.id, { glucose_unit: nextUnit });
      setUser(updated);
    } catch (err) {
      console.warn('Failed to update glucose unit', err);
      Alert.alert('Not saved', 'Could not update glucose unit right now.');
    }
  };

  const handleStartTimer = async (targetMinutes: 60 | 120) => {
    const linkedMeal = todayMeals.find((m) => m.id === selectedMealId);
    try {
      const { identifier, dueAtIso } = await schedulePostMealGlucoseTimer(targetMinutes, linkedMeal?.meal_name);
      setActivePostMealTimer({
        mealLogId: linkedMeal?.id,
        mealName: linkedMeal?.meal_name,
        targetMinutes,
        startedAtIso: new Date().toISOString(),
        dueAtIso,
        notificationId: identifier,
      });
      setContext(targetMinutes === 60 ? 'post_1h' : 'post_2h');
      setNowMs(Date.now());
    } catch (err) {
      console.warn('Failed to schedule post-meal glucose timer', err);
      Alert.alert('Timer unavailable', 'Allow notifications in device settings to receive the post-meal alert.');
    }
  };

  const handleCancelTimer = async () => {
    await cancelPostMealGlucoseTimer().catch(() => {});
    setActivePostMealTimer(null);
  };

  const handleSave = async () => {
    const numeric = parseFloat(valueInput.replace(',', '.'));
    if (!Number.isFinite(numeric) || numeric <= 0) return;

    const valueMgdl = toMgdl(numeric, unit);
    if (valueMgdl < 20 || valueMgdl > 700) {
      Alert.alert('Check value', `Please enter a valid glucose reading in ${unit}.`);
      return;
    }

    const parsedCarbs = parseFloat(carbsInput);
    const carbsG = Number.isFinite(parsedCarbs) && parsedCarbs >= 0 && parsedCarbs <= 500 ? parsedCarbs : null;

    setIsSaving(true);
    Keyboard.dismiss();

    try {
      if (user?.id) {
        const log = await trackingService.logGlucose(user.id, valueMgdl, context, currentWeek, {
          mealLogId: selectedMealId,
          carbsG,
        });
        addGlucoseLog(log);
      }

      if (activePostMealTimer && (context === 'post_1h' || context === 'post_2h')) {
        await cancelPostMealGlucoseTimer().catch(() => {});
        setActivePostMealTimer(null);
      }

      const status = classifyGlucoseReading(valueMgdl, context, targets);
      if (status === 'below_reference') {
        Alert.alert(
          'Low reading noted',
          'This reading is below your reference low threshold. Follow your care team’s plan for low blood sugar and contact your provider if you feel unwell.'
        );
      }

      setValueInput('');
      setCarbsInput('');
      setSelectedMealId(null);
    } catch (err) {
      console.warn('Failed to save glucose log', err);
      Alert.alert('Not saved', 'Could not save this glucose reading. Check your connection and try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = (row: GlucoseLog) => {
    if (!user?.id) return;
    Alert.alert('Delete reading', `Remove ${formatGlucose(Number(row.value_mgdl), unit)}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await trackingService.deleteGlucose(user.id, row.id);
            removeGlucoseLog(row.id);
          } catch {
            Alert.alert('Not deleted', 'Could not remove this reading right now.');
          }
        },
      },
    ]);
  };

  const openTargetsModal = () => {
    setFastingMaxDraft(String(fromMgdl(targets.fasting_max_mgdl, unit)));
    setPost1hMaxDraft(String(fromMgdl(targets.post_1h_max_mgdl, unit)));
    setPost2hMaxDraft(String(fromMgdl(targets.post_2h_max_mgdl, unit)));
    setShowTargetsModal(true);
  };

  const handleSaveTargets = async () => {
    if (!user?.id) return;
    const f = parseFloat(fastingMaxDraft.replace(',', '.'));
    const h1 = parseFloat(post1hMaxDraft.replace(',', '.'));
    const h2 = parseFloat(post2hMaxDraft.replace(',', '.'));
    if (!Number.isFinite(f) || !Number.isFinite(h1) || !Number.isFinite(h2)) {
      Alert.alert('Check targets', 'Please enter valid numbers for all target fields.');
      return;
    }

    try {
      setIsSavingTargets(true);
      const updated = await authService.updateUserProfile(user.id, {
        glucose_targets: {
          fasting_max_mgdl: toMgdl(f, unit),
          post_1h_max_mgdl: toMgdl(h1, unit),
          post_2h_max_mgdl: toMgdl(h2, unit),
          low_mgdl: targets.low_mgdl,
        },
      });
      setUser(updated);
      setShowTargetsModal(false);
    } catch {
      Alert.alert('Not saved', 'Could not save your reference targets.');
    } finally {
      setIsSavingTargets(false);
    }
  };

  const timerMsLeft = activePostMealTimer ? new Date(activePostMealTimer.dueAtIso).getTime() - nowMs : 0;
  const mealMap = useMemo(() => new Map(mealLogs.map((m) => [m.id, m.meal_name])), [mealLogs]);

  return (
    <Card variant="elevated" marginBottom="m" style={{ borderRadius: 20, overflow: 'hidden' }}>
      <LinearGradient
        colors={[theme.colors.surfaceElevated, theme.colors.mintLight]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 20 }}
      />

      <Box flexDirection="row" alignItems="center" justifyContent="space-between" marginBottom="s">
        <Box flexDirection="row" alignItems="center" flex={1}>
          <Box
            width={36}
            height={36}
            borderRadius="full"
            backgroundColor="info"
            alignItems="center"
            justifyContent="center"
          >
            <TestTubeIcon size={18} color="#FFFFFF" weight="fill" />
          </Box>
          <Box marginLeft="s" flex={1}>
            <Text variant="h3">Glucose Diary</Text>
            <Text variant="caption" color="textSecondary">
              Meal-linked GDM log & post-meal timer
            </Text>
          </Box>
        </Box>

        <Touchable
          onPress={openTargetsModal}
          accessibilityRole="button"
          accessibilityLabel="Edit clinician glucose targets"
        >
          <Box
            width={34}
            height={34}
            borderRadius="full"
            backgroundColor="surfaceFrosted"
            borderWidth={1}
            borderColor="border"
            alignItems="center"
            justifyContent="center"
          >
            <SlidersHorizontalIcon size={16} color={theme.colors.textPrimary} />
          </Box>
        </Touchable>
      </Box>

      {/* Unit Toggle */}
      <Box flexDirection="row" alignItems="center" justifyContent="space-between" marginBottom="s">
        <Text variant="micro" weight="bold" color="textSecondary">
          UNIT
        </Text>
        <Box flexDirection="row" gap="xs">
          {(['mg/dL', 'mmol/L'] as const).map((option) => {
            const selected = unit === option;
            return (
              <Touchable key={option} onPress={() => handleUnitSwitch(option)}>
                <Box
                  paddingHorizontal="m"
                  paddingVertical="xs"
                  borderRadius="full"
                  borderWidth={1}
                  backgroundColor={selected ? 'info' : 'surfaceFrosted'}
                  borderColor={selected ? 'info' : 'border'}
                >
                  <Text variant="micro" weight="bold" color={selected ? 'textInverse' : 'textSecondary'}>
                    {option}
                  </Text>
                </Box>
              </Touchable>
            );
          })}
        </Box>
      </Box>

      {/* Post-meal timer card */}
      <Box
        backgroundColor="surfaceFrosted"
        borderRadius="l"
        padding="m"
        borderWidth={1}
        borderColor={activePostMealTimer ? 'info' : 'border'}
        marginBottom="m"
      >
        {activePostMealTimer ? (
          <Box flexDirection="row" alignItems="center" justifyContent="space-between">
            <Box flexDirection="row" alignItems="center" gap="s" flex={1}>
              <BellRingingIcon size={20} color={theme.colors.info} weight="fill" />
              <Box flex={1}>
                <Text variant="bodySmall" weight="bold" color="textPrimary">
                  {timerMsLeft > 0
                    ? `${activePostMealTimer.targetMinutes === 60 ? '1h' : '2h'} check in ${formatCountdown(timerMsLeft)}`
                    : 'Time to check post-meal glucose'}
                </Text>
                {activePostMealTimer.mealName && (
                  <Text variant="micro" color="textMuted" numberOfLines={1}>
                    Meal: {activePostMealTimer.mealName}
                  </Text>
                )}
              </Box>
            </Box>
            <Touchable onPress={handleCancelTimer} accessibilityLabel="Cancel post-meal timer">
              <XCircleIcon size={22} color={theme.colors.textMuted} />
            </Touchable>
          </Box>
        ) : (
          <Box gap="s">
            <Box flexDirection="row" alignItems="center" gap="xs">
              <ClockIcon size={15} color={theme.colors.info} weight="bold" />
              <Text variant="caption" weight="semibold" color="textPrimary">
                Start post-meal reminder timer
              </Text>
            </Box>
            <Box flexDirection="row" gap="s">
              <Box flex={1}>
                <Button title="1h Timer" onPress={() => handleStartTimer(60)} variant="outline" size="sm" />
              </Box>
              <Box flex={1}>
                <Button title="2h Timer" onPress={() => handleStartTimer(120)} variant="outline" size="sm" />
              </Box>
            </Box>
          </Box>
        )}
      </Box>

      {/* Measurement Context */}
      <Text variant="micro" weight="bold" color="textSecondary" marginBottom="xs">
        CONTEXT
      </Text>
      <Box flexDirection="row" flexWrap="wrap" gap="xs" marginBottom="m">
        {GLUCOSE_CONTEXT_OPTIONS.map((opt) => {
          const selected = context === opt.value;
          return (
            <Touchable key={opt.value} onPress={() => setContext(opt.value)}>
              <Box
                paddingHorizontal="m"
                paddingVertical="xs"
                borderRadius="full"
                borderWidth={1}
                backgroundColor={selected ? 'info' : 'surfaceFrosted'}
                borderColor={selected ? 'info' : 'border'}
              >
                <Text variant="caption" weight={selected ? 'bold' : 'regular'} color={selected ? 'textInverse' : 'textPrimary'}>
                  {opt.shortLabel}
                </Text>
              </Box>
            </Touchable>
          );
        })}
      </Box>

      {/* Optional meal link */}
      {todayMeals.length > 0 && (
        <Box marginBottom="m">
          <Text variant="micro" weight="bold" color="textSecondary" marginBottom="xs">
            LINK TO MEAL (OPTIONAL)
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {todayMeals.map((meal) => {
              const selected = selectedMealId === meal.id;
              return (
                <Touchable
                  key={meal.id}
                  onPress={() => {
                    setSelectedMealId(selected ? null : meal.id);
                    if (!selected && meal.carbs_g != null) {
                      setCarbsInput(String(Math.round(meal.carbs_g)));
                    }
                  }}
                >
                  <Box
                    paddingHorizontal="m"
                    paddingVertical="xs"
                    borderRadius="full"
                    borderWidth={1}
                    backgroundColor={selected ? 'accentLight' : 'surfaceFrosted'}
                    borderColor={selected ? 'accent' : 'border'}
                  >
                    <Text variant="micro" weight={selected ? 'bold' : 'regular'} color={selected ? 'accent' : 'textPrimary'}>
                      {meal.meal_name}
                    </Text>
                  </Box>
                </Touchable>
              );
            })}
          </ScrollView>
        </Box>
      )}

      {/* Inputs */}
      <Box flexDirection="row" gap="s" marginBottom="s">
        <Box
          flex={1.4}
          flexDirection="row"
          alignItems="center"
          borderWidth={1}
          borderColor="border"
          borderRadius="m"
          paddingHorizontal="m"
          backgroundColor="surfaceFrosted"
        >
          <TextInput
            style={{ ...inputTextStyle, flex: 1, color: theme.colors.textPrimary, paddingVertical: 11 }}
            placeholder={unit === 'mmol/L' ? 'e.g. 6.4' : 'e.g. 118'}
            placeholderTextColor={theme.colors.textMuted}
            keyboardType="decimal-pad"
            value={valueInput}
            onChangeText={setValueInput}
            maxLength={6}
            accessibilityLabel={`Blood glucose value in ${unit}`}
          />
          <Text variant="caption" color="textSecondary">{unit}</Text>
        </Box>

        <Box
          flex={1}
          flexDirection="row"
          alignItems="center"
          borderWidth={1}
          borderColor="border"
          borderRadius="m"
          paddingHorizontal="m"
          backgroundColor="surfaceFrosted"
        >
          <TextInput
            style={{ ...inputTextStyle, flex: 1, color: theme.colors.textPrimary, paddingVertical: 11 }}
            placeholder="Carbs"
            placeholderTextColor={theme.colors.textMuted}
            keyboardType="numeric"
            value={carbsInput}
            onChangeText={setCarbsInput}
            maxLength={3}
            accessibilityLabel="Carbohydrates in grams"
          />
          <Text variant="caption" color="textSecondary">g</Text>
        </Box>
      </Box>

      <Button
        title="Log Glucose"
        onPress={handleSave}
        loading={isSaving}
        disabled={!valueInput || isSaving}
        variant="primary"
        size="sm"
      />

      {/* Recent history */}
      {glucoseLogs.length > 0 && (
        <Box marginTop="m" paddingTop="m" borderTopWidth={1} borderColor="border" gap="xs">
          <Text variant="label" color="textSecondary" marginBottom="xs">
            Recent Glucose Readings
          </Text>
          {glucoseLogs.slice(0, 6).map((row) => {
            const cls = classifyGlucoseReading(Number(row.value_mgdl), row.measurement_context, targets);
            const badgeColor =
              cls === 'above_reference' ? theme.colors.error : cls === 'below_reference' ? theme.colors.warning : theme.colors.secondary;
            const badgeLabel =
              cls === 'above_reference' ? 'Above ref' : cls === 'below_reference' ? 'Below ref' : 'In ref';
            const mealName = row.meal_log_id ? mealMap.get(row.meal_log_id) : undefined;
            return (
              <Box
                key={row.id}
                flexDirection="row"
                alignItems="center"
                justifyContent="space-between"
                backgroundColor="surfaceFrosted"
                borderRadius="m"
                paddingHorizontal="m"
                paddingVertical="s"
                borderWidth={1}
                borderColor="border"
              >
                <Box flex={1} marginRight="s">
                  <Box flexDirection="row" alignItems="center" gap="xs" flexWrap="wrap">
                    <Text variant="bodySmall" weight="bold" color="textPrimary">
                      {formatGlucose(Number(row.value_mgdl), unit)}
                    </Text>
                    <Text variant="micro" color="textSecondary">
                      {getGlucoseContextLabel(row.measurement_context)}
                    </Text>
                    <Text variant="micro" weight="bold" style={{ color: badgeColor }}>
                      {badgeLabel}
                    </Text>
                  </Box>
                  <Text variant="micro" color="textMuted">
                    {formatLogTimestamp(row.logged_at)}
                    {mealName ? ` · ${mealName}` : ''}
                    {row.carbs_g != null ? ` · ${row.carbs_g}g carbs` : ''}
                  </Text>
                </Box>
                <Touchable onPress={() => handleDelete(row)} accessibilityLabel="Delete glucose reading">
                  <TrashIcon size={15} color={theme.colors.textMuted} />
                </Touchable>
              </Box>
            );
          })}
        </Box>
      )}

      <Text variant="micro" color="textMuted" marginTop="s">
        Personal log only — not a medical device and does not calculate insulin doses. Reference limits default to general ADA/ACOG guidance (fasting ≤{formatGlucose(targets.fasting_max_mgdl, unit)}, 1h ≤{formatGlucose(targets.post_1h_max_mgdl, unit)}, 2h ≤{formatGlucose(targets.post_2h_max_mgdl, unit)}). Confirm your targets with your clinician.
      </Text>

      {/* Targets modal */}
      <Modal visible={showTargetsModal} transparent animationType="fade" onRequestClose={() => setShowTargetsModal(false)}>
        <Box flex={1} backgroundColor="overlay" justifyContent="center" alignItems="center" padding="m">
          <Card variant="elevated" style={{ width: '100%', maxWidth: 360, borderRadius: 24, padding: 20, backgroundColor: '#FFFFFF' }}>
            <Box flexDirection="row" justifyContent="space-between" alignItems="center" marginBottom="s">
              <Text variant="h3">Clinician Targets ({unit})</Text>
              <CloseButton onPress={() => setShowTargetsModal(false)} accessibilityLabel="Close glucose targets" />
            </Box>
            <Text variant="caption" color="textSecondary" marginBottom="m">
              Enter the upper reference limits given by your OB-GYN or endocrinologist.
            </Text>
            <Box gap="s" marginBottom="m">
              {[
                { label: 'Fasting max', value: fastingMaxDraft, set: setFastingMaxDraft },
                { label: '1h post-meal max', value: post1hMaxDraft, set: setPost1hMaxDraft },
                { label: '2h post-meal max', value: post2hMaxDraft, set: setPost2hMaxDraft },
              ].map((field) => (
                <Box key={field.label} flexDirection="row" alignItems="center" justifyContent="space-between">
                  <Text variant="bodySmall" color="textPrimary">{field.label}</Text>
                  <Box borderWidth={1} borderColor="border" borderRadius="m" paddingHorizontal="m" width={110}>
                    <TextInput
                      style={{ ...inputTextStyle, color: theme.colors.textPrimary, paddingVertical: 8 }}
                      keyboardType="decimal-pad"
                      value={field.value}
                      onChangeText={field.set}
                    />
                  </Box>
                </Box>
              ))}
            </Box>
            <Button title="Save Targets" onPress={handleSaveTargets} loading={isSavingTargets} variant="primary" size="sm" />
          </Card>
        </Box>
      </Modal>
    </Card>
  );
}
