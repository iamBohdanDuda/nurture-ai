import React, { useEffect, useState } from 'react';
import { Alert, Modal, Platform, ScrollView, Share, StyleSheet, Switch, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@shopify/restyle';
import {
  BellIcon,
  CalendarIcon,
  ExportIcon,
  FingerprintIcon,
  GearIcon,
  LockIcon,
  ScalesIcon,
  ScanSmileyIcon,
  SparkleIcon,
  UserIcon,
} from 'phosphor-react-native';
import { supabase } from '@/config/supabase';
import { Screen } from '@/components/layout/Screen';
import { ModalHeader } from '@/components/layout/ModalHeader';
import { CloseButton } from '@/components/layout/CloseButton';
import { Box, Text, Card } from '@/theme/restyleComponents';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  DatingMethodSelector,
  buildDatingPayload,
  type DatingMethodValue,
} from '@/components/pregnancy/DatingMethodSelector';
import { Touchable } from '@/components/primitives/Touchable';
import { useAuthStore } from '@/stores/authStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { usePregnancyWeek } from '@/hooks/usePregnancyWeek';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { authService } from '@/features/auth/services/authService';
import { biometricAuthService, type BiometricStatus } from '@/features/auth/services/biometricAuthService';
import { trackingService } from '@/features/tracking/services/trackingService';
import { cancelAllScheduledNotifications } from '@/config/notifications';
import { defaultBabyLabels, formatDate, formatGaDays, resolveBabyLabels, toISODateKey, toLocalCalendarDate } from '@/utils/date';
import { parseDecimal } from '@/utils/number';
import { formatWeight, fromKg, HEIGHT_RANGE_CM, toKg, WEIGHT_RANGE_KG } from '@/utils/weight';
import { HEALTH_CONDITIONS } from '@/utils/pregnancy';
import { type ArchivedPregnancy, type GlucoseUnit, type MultiplesType, type SizeDisplayMode } from '@/types/database';
import appTheme, { type Theme } from '@/theme/theme';

export default function SettingsScreen() {
  const theme = useTheme<Theme>();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const tier = useSubscriptionStore((s) => s.tier);
  const weightUnit = useTrackingStore((s) => s.weightUnit);
  const setWeightUnit = useTrackingStore((s) => s.setWeightUnit);
  const clearActivePregnancyLogs = useTrackingStore((s) => s.clearActivePregnancyLogs);
  const {
    gestationalLabel,
    dueDate,
    datingSource,
    isObLocked,
    isWaitingMode,
    stillWaitingConfirmedAt,
    babyCount,
    babyLabels,
    multiplesType,
    sizeDisplayMode,
    isPausedLoss,
  } = usePregnancyWeek();
  const { signOut, deleteAccount } = useAuth();
  const [archivedPregnancies, setArchivedPregnancies] = useState<ArchivedPregnancy[]>([]);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [preWeightDraft, setPreWeightDraft] = useState('');
  const [heightDraft, setHeightDraft] = useState(user?.height_cm ? String(user.height_cm) : '');
  const [isSavingBaseline, setIsSavingBaseline] = useState(false);

  const [firstName, setFirstName] = useState(user?.first_name ?? '');
  const [isEditingName, setIsEditingName] = useState(false);
  const [isSavingName, setIsSavingName] = useState(false);
  const [babyLabelsDraft, setBabyLabelsDraft] = useState<string[]>(babyLabels);
  const [isSavingBabyLabels, setIsSavingBabyLabels] = useState(false);

  useEffect(() => {
    const kg = user?.pre_pregnancy_weight_kg;
    setPreWeightDraft(kg ? String(Number(fromKg(kg, weightUnit).toFixed(2))) : '');
  }, [user?.pre_pregnancy_weight_kg, weightUnit]);

  useEffect(() => {
    setBabyLabelsDraft(babyLabels);
  }, [babyLabels.join('|'), babyCount]);

  const buildDatingValueFromUser = (): DatingMethodValue => {
    const gaTotal = user?.ultrasound_ga_days ?? 56;
    return {
      datingSource: user?.dating_source ?? 'lmp',
      obLockEnabled: Boolean(user?.ob_lock_enabled),
      pregnancyStartDate: toLocalCalendarDate(user?.pregnancy_start_date) ?? new Date(),
      dueDate: toLocalCalendarDate(user?.locked_due_date) ?? dueDate,
      ultrasoundDate: toLocalCalendarDate(user?.ultrasound_date),
      ultrasoundGaWeeks: Math.floor(gaTotal / 7),
      ultrasoundGaDays: gaTotal % 7,
    };
  };

  // OB-Lock & dating picker state
  const [datingSheet, setDatingSheet] = useState<'edit' | 'new_journey' | null>(null);
  const [datingDraft, setDatingDraft] = useState<DatingMethodValue>(buildDatingValueFromUser);
  const [isSavingDate, setIsSavingDate] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Biometric sign-in state
  const [biometricStatus, setBiometricStatus] = useState<BiometricStatus | null>(null);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [showBiometricPasswordForm, setShowBiometricPasswordForm] = useState(false);
  const [biometricPassword, setBiometricPassword] = useState('');
  const [biometricPasswordError, setBiometricPasswordError] = useState<string | null>(null);
  const [isEnablingBiometrics, setIsEnablingBiometrics] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      biometricAuthService.getBiometricStatus(),
      biometricAuthService.hasStoredCredentials(user?.email),
    ])
      .then(([status, hasCredentials]) => {
        if (!active) return;
        setBiometricStatus(status);
        setBiometricEnabled(Boolean(status.available && hasCredentials));
      })
      .catch(() => {
        if (active) setBiometricEnabled(false);
      });
    return () => {
      active = false;
    };
  }, [user?.email]);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    trackingService
      .listArchivedPregnancies(user.id)
      .then((rows) => {
        if (active) setArchivedPregnancies(rows);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id]);

  const handleUpdateProfileField = async (updates: Parameters<typeof authService.updateUserProfile>[1]) => {
    if (!user?.id) return;
    try {
      const updated = await authService.updateUserProfile(user.id, updates);
      setUser(updated);
    } catch (err: any) {
      Alert.alert('Not saved', err?.message ?? 'Could not update setting right now.');
    }
  };

  const handleSetBabyCount = async (count: 1 | 2 | 3) => {
    if (count === babyCount) return; // would replace the names the user typed
    const nextType: MultiplesType | null =
      count === 1 ? null : count === 3 ? 'triplets_unspecified' : multiplesType ?? 'unknown';
    const nextLabels = defaultBabyLabels(count);
    setBabyLabelsDraft(nextLabels);
    await handleUpdateProfileField({
      baby_count: count,
      baby_labels: nextLabels,
      multiples_type: nextType,
    });
  };

  const handleSaveBabyLabels = async () => {
    setIsSavingBabyLabels(true);
    try {
      await handleUpdateProfileField({
        baby_labels: resolveBabyLabels(babyCount, babyLabelsDraft),
      });
    } finally {
      setIsSavingBabyLabels(false);
    }
  };

  const handleToggleCondition = async (condition: string) => {
    const current = user?.health_conditions ?? [];
    const next = current.includes(condition)
      ? current.filter((c) => c !== condition)
      : [...current, condition];
    await handleUpdateProfileField({ health_conditions: next });
  };

  const handleSaveBaseline = async () => {
    const typedWeight = parseDecimal(preWeightDraft);
    const weightKg = typedWeight === null ? null : toKg(typedWeight, weightUnit);
    const heightCm = parseDecimal(heightDraft, HEIGHT_RANGE_CM.min, HEIGHT_RANGE_CM.max);
    const weightOk = weightKg !== null && weightKg >= WEIGHT_RANGE_KG.min && weightKg <= WEIGHT_RANGE_KG.max;
    if ((preWeightDraft.trim() && !weightOk) || (heightDraft.trim() && heightCm === null)) {
      Alert.alert(
        'Check your measurements',
        `Enter a weight between ${formatWeight(WEIGHT_RANGE_KG.min, weightUnit)} and ${formatWeight(WEIGHT_RANGE_KG.max, weightUnit)} and a height between ${HEIGHT_RANGE_CM.min} and ${HEIGHT_RANGE_CM.max} cm, or leave them empty.`
      );
      return;
    }
    setIsSavingBaseline(true);
    await handleUpdateProfileField({ pre_pregnancy_weight_kg: weightKg, height_cm: heightCm });
    setIsSavingBaseline(false);
  };

  const handlePauseForLoss = () => {
    if (!user?.id) return;
    Alert.alert(
      'Pause after pregnancy loss',
      'All prenatal notifications, baby-size cards, and countdowns will stop immediately. This pregnancy will be saved in your Previous Pregnancies history so you can export it or delete it anytime. Your account remains active.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Pause & Archive',
          onPress: async () => {
            try {
              setIsUpdatingStatus(true);
              const snapshot = await trackingService.buildPregnancySnapshot(user.id);
              const archived = await trackingService.archivePregnancy(user.id, {
                label: `Pregnancy (${formatDate(user.pregnancy_start_date, 'MMM yyyy')})`,
                status: 'paused_loss',
                pregnancy_start_date: user.pregnancy_start_date,
                due_date: user.locked_due_date ?? toISODateKey(dueDate),
                baby_count: babyCount,
                baby_labels: user.baby_labels ?? defaultBabyLabels(babyCount),
                multiples_type: multiplesType,
                health_conditions: user.health_conditions ?? [],
                dietary_preferences: user.dietary_preferences ?? [],
                snapshot,
              });
              const updated = await authService.updateUserProfile(user.id, {
                pregnancy_status: 'paused_loss',
                pregnancy_status_changed_at: new Date().toISOString(),
              });
              await cancelAllScheduledNotifications().catch(() => {});
              setArchivedPregnancies((prev) => [archived, ...prev]);
              setUser(updated);
            } catch (err: any) {
              Alert.alert('Could not pause', err?.message ?? 'Please try again.');
            } finally {
              setIsUpdatingStatus(false);
            }
          },
        },
      ]
    );
  };

  const openNewJourney = () => {
    setDatingDraft({
      datingSource: 'lmp',
      obLockEnabled: false,
      pregnancyStartDate: null,
      dueDate: null,
      ultrasoundDate: null,
      ultrasoundGaWeeks: 8,
      ultrasoundGaDays: 0,
    });
    setDatingSheet('new_journey');
  };

  const clearPreviousLogs = async (userId: string, before: string) => {
    try {
      await trackingService.deleteActivePregnancyLogs(userId, before);
      clearActivePregnancyLogs();
    } catch (err) {
      console.warn('Failed to clear previous pregnancy logs', err);
      Alert.alert(
        'Old logs are still here',
        'Your new journey has started, but the previous logs could not be cleared. Check your connection and try again.',
        [
          { text: 'Later', style: 'cancel' },
          { text: 'Try Again', onPress: () => clearPreviousLogs(userId, before) },
        ]
      );
    }
  };

  const handleStartNewPregnancy = async () => {
    if (!user?.id) return;
    const dating = buildDatingPayload(datingDraft);
    if (!dating) {
      Alert.alert('Select a date', 'Please choose a valid date before starting.');
      return;
    }
    try {
      setIsUpdatingStatus(true);
      // Logs may have been added since the pause, so the saved copy is refreshed before anything is deleted.
      // No copy means the user deleted it, so none is made again.
      const before = new Date().toISOString();
      const archives = await trackingService.listArchivedPregnancies(user.id);
      const previous = archives.find(
        (row) => row.status === 'paused_loss' && row.pregnancy_start_date === user.pregnancy_start_date
      );
      if (previous) {
        const snapshot = await trackingService.buildPregnancySnapshot(user.id);
        const refreshed = await trackingService.updateArchivedSnapshot(user.id, previous.id, snapshot);
        setArchivedPregnancies(archives.map((row) => (row.id === refreshed.id ? refreshed : row)));
      }
      const updated = await authService.updateUserProfile(user.id, {
        ...dating,
        pregnancy_status: 'active',
        pregnancy_status_changed_at: new Date().toISOString(),
        still_waiting_confirmed_at: null,
        baby_count: 1,
        baby_labels: defaultBabyLabels(1),
        multiples_type: null,
      });
      setUser(updated);
      setDatingSheet(null);
      await clearPreviousLogs(user.id, before);
    } catch (err: any) {
      Alert.alert('Could not start new journey', err?.message ?? 'Please try again.');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleExportArchive = async (item: ArchivedPregnancy) => {
    try {
      await Share.share({
        title: `${item.label} Export`,
        message: JSON.stringify(item, null, 2),
      });
    } catch (err: any) {
      Alert.alert('Export Failed', err?.message ?? 'Could not export archived pregnancy.');
    }
  };

  const handleDeleteArchive = (item: ArchivedPregnancy) => {
    if (!user?.id) return;
    Alert.alert(
      'Delete previous pregnancy',
      `Permanently remove "${item.label}" from your history? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await trackingService.deleteArchivedPregnancy(user.id, item.id);
              setArchivedPregnancies((prev) => prev.filter((row) => row.id !== item.id));
            } catch (err: any) {
              Alert.alert('Not deleted', err?.message ?? 'Could not delete archived pregnancy.');
            }
          },
        },
      ]
    );
  };

  const handleToggleBiometrics = async (nextValue: boolean) => {
    if (!nextValue) {
      await biometricAuthService.clearCredentials();
      setBiometricEnabled(false);
      setShowBiometricPasswordForm(false);
      setBiometricPassword('');
      setBiometricPasswordError(null);
      return;
    }

    if (!biometricStatus?.available) {
      Alert.alert(
        'Biometrics Unavailable',
        'Please set up Face ID or Touch ID in your device settings to enable biometric sign-in.'
      );
      return;
    }

    if (!user?.email) return;
    const hasCredentials = await biometricAuthService.hasStoredCredentials(user.email);
    if (hasCredentials) {
      setBiometricEnabled(true);
      return;
    }

    setBiometricPassword('');
    setBiometricPasswordError(null);
    setShowBiometricPasswordForm(true);
  };

  const handleConfirmBiometricPassword = async () => {
    if (!user?.email || !user?.id) return;
    if (!biometricPassword) {
      setBiometricPasswordError('Please enter your password to enable biometric sign-in.');
      return;
    }

    try {
      setIsEnablingBiometrics(true);
      setBiometricPasswordError(null);
      await authService.signInWithEmail(user.email, biometricPassword);
      const result = await biometricAuthService.enableBiometrics(
        user.email,
        biometricPassword,
        user.id
      );
      if (result.status === 'enabled') {
        setBiometricEnabled(true);
        setShowBiometricPasswordForm(false);
        setBiometricPassword('');
      } else if (result.status === 'failed') {
        setBiometricPasswordError(result.message);
      }
    } catch (err: any) {
      setBiometricPasswordError(err?.message ?? 'Incorrect password. Please try again.');
    } finally {
      setIsEnablingBiometrics(false);
    }
  };

  const handleExportData = async () => {
    if (!user?.id) return;
    try {
      setIsExporting(true);
      const userId = user.id;
      const [
        profileRes,
        memoryRes,
        chatsRes,
        chatHistoryRes,
        hydrationRes,
        symptomsRes,
        mealsRes,
        vitaminsRes,
        weightRes,
        kicksRes,
        glucoseRes,
        bloodPressureRes,
        archivedRes,
        remindersRes,
        notificationPreferencesRes,
        habitProposalsRes,
        healthLogProposalsRes,
      ] = await Promise.all([
        supabase.from('users').select('*').eq('id', userId).maybeSingle(),
        supabase.from('user_memory').select('*').eq('user_id', userId).maybeSingle(),
        supabase.from('chats').select('*').eq('user_id', userId),
        supabase.from('chat_history').select('*').eq('user_id', userId),
        supabase.from('hydration_logs').select('*').eq('user_id', userId),
        supabase.from('symptom_logs').select('*').eq('user_id', userId),
        supabase.from('meal_logs').select('*').eq('user_id', userId),
        supabase.from('vitamin_logs').select('*').eq('user_id', userId),
        supabase.from('weight_logs').select('*').eq('user_id', userId),
        supabase.from('kick_logs').select('*').eq('user_id', userId),
        supabase.from('glucose_logs').select('*').eq('user_id', userId),
        supabase.from('blood_pressure_logs').select('*').eq('user_id', userId),
        supabase.from('archived_pregnancies').select('*').eq('user_id', userId),
        supabase.from('reminders').select('*').eq('user_id', userId),
        supabase.from('notification_preferences').select('*').eq('user_id', userId).maybeSingle(),
        supabase.from('habit_proposals').select('*').eq('user_id', userId),
        supabase.from('health_log_proposals').select('*').eq('user_id', userId),
      ]);

      const exportPayload = {
        exported_at: new Date().toISOString(),
        profile: profileRes.data ?? null,
        ai_memory: memoryRes.data ?? null,
        chats: chatsRes.data ?? [],
        chat_history: chatHistoryRes.data ?? [],
        tracking_logs: {
          hydration: hydrationRes.data ?? [],
          symptoms: symptomsRes.data ?? [],
          meals: mealsRes.data ?? [],
          vitamins: vitaminsRes.data ?? [],
          weight: weightRes.data ?? [],
          kicks: kicksRes.data ?? [],
          glucose: glucoseRes.data ?? [],
          blood_pressure: bloodPressureRes.data ?? [],
        },
        archived_pregnancies: archivedRes.data ?? [],
        reminders: remindersRes.data ?? [],
        notification_preferences: notificationPreferencesRes.data ?? null,
        habit_proposals: habitProposalsRes.data ?? [],
        health_log_proposals: healthLogProposalsRes.data ?? [],
      };

      await Share.share({
        title: 'NurtureAI Data Export',
        message: JSON.stringify(exportPayload, null, 2),
      });
    } catch (err: any) {
      Alert.alert('Export Failed', err?.message ?? 'Could not export your data right now.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDeleteAccount = () => {
    const storeName = Platform.OS === 'ios' ? 'Apple App Store' : 'Google Play';
    const subWarning =
      tier === 'premium'
        ? `\n\nImportant: You currently have an active Nurture+ subscription. Deleting your app account does NOT cancel your ${storeName} billing—please cancel your subscription in ${storeName} settings.`
        : `\n\nNote: If you have an active ${storeName} subscription, deleting your app account does not cancel store billing.`;

    Alert.alert(
      'Delete Account',
      `Are you sure you want to delete your account? All your pregnancy tracking history, chat history, and saved memory will be permanently removed. This action cannot be undone.${subWarning}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Permanently',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteAccount();
              router.replace('/(auth)/login');
            } catch (err: any) {
              Alert.alert('Error', err.message ?? 'Failed to delete account');
            }
          },
        },
      ]
    );
  };

  const handleSaveName = async () => {
    if (!user?.id) return;
    try {
      setIsSavingName(true);
      const updated = await authService.updateUserProfile(user.id, {
        first_name: firstName.trim(),
      });
      setUser(updated);
      setIsEditingName(false);
      Alert.alert('Success', 'Profile name updated!');
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Failed to update name');
    } finally {
      setIsSavingName(false);
    }
  };

  const handleOpenDatePicker = () => {
    setDatingDraft(buildDatingValueFromUser());
    setDatingSheet('edit');
  };

  const handleSaveStartDate = async () => {
    if (!user?.id) return;
    const payload = buildDatingPayload(datingDraft);
    if (!payload) {
      Alert.alert('Select a date', 'Please choose a valid date before saving.');
      return;
    }
    try {
      setIsSavingDate(true);
      const updated = await authService.updateUserProfile(user.id, payload);
      setUser(updated);
      setDatingSheet(null);
      Alert.alert(
        'Saved',
        payload.ob_lock_enabled
          ? 'Your doctor-confirmed due date is now locked (OB-Lock). Your timeline has been updated.'
          : 'Pregnancy dating updated! Your due date and week progress have been recalculated.'
      );
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Failed to update pregnancy date');
    } finally {
      setIsSavingDate(false);
    }
  };

  const datingBadgeLabel =
    datingSource === 'doctor_edd'
      ? 'OB-Locked (Doctor EDD)'
      : datingSource === 'ultrasound'
      ? isObLocked
        ? 'OB-Locked (Ultrasound)'
        : 'Ultrasound Scan'
      : 'Last Period (LMP)';

  return (
    <Screen scrollable={false} padded={false} safeTop={false} backgroundColor="mainBackground">
      <ModalHeader
        title="Settings"
        subtitle="Preferences & account management"
        icon={GearIcon}
        onClose={() => router.back()}
        closeLabel="Close settings"
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: 16,
          gap: 16,
          paddingBottom: Math.max(insets.bottom + 24, 32),
        }}
      >
        {/* Pregnancy Tracker Settings Card */}
        <Card variant="elevated" style={styles.card}>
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
              <CalendarIcon size={18} color={theme.colors.primary} weight="fill" />
            </Box>
            <Box>
              <Text variant="h3" color="textPrimary">
                Pregnancy Details
              </Text>
              <Text variant="caption" color="textMuted">
                Milestone dates & due week tracking
              </Text>
            </Box>
          </Box>

          <Box
            backgroundColor="mainBackground"
            borderRadius="l"
            padding="m"
            gap="s"
            marginBottom="m"
            borderWidth={1}
            borderColor="border"
          >
            <Box flexDirection="row" justifyContent="space-between" alignItems="center">
              <Text variant="bodySmall" color="textSecondary">Dating Method</Text>
              <Box
                flexDirection="row"
                alignItems="center"
                gap="xs"
                backgroundColor={isObLocked ? 'primaryLight' : 'warmSurfaceSoft'}
                borderRadius="full"
                paddingHorizontal="s"
                paddingVertical="xs"
              >
                {isObLocked && <LockIcon size={12} color={theme.colors.primary} weight="fill" />}
                <Text
                  variant="caption"
                  weight="semibold"
                  color={isObLocked ? 'primaryDark' : 'textPrimary'}
                >
                  {datingBadgeLabel}
                </Text>
              </Box>
            </Box>
            {datingSource === 'ultrasound' && user?.ultrasound_date && user?.ultrasound_ga_days != null && (
              <>
                <Box height={1} backgroundColor="border" />
                <Box flexDirection="row" justifyContent="space-between" alignItems="center">
                  <Text variant="bodySmall" color="textSecondary">Ultrasound Anchor</Text>
                  <Text variant="bodySmall" weight="semibold" color="textPrimary">
                    {formatDate(user.ultrasound_date, 'MMM d, yyyy')} at {formatGaDays(user.ultrasound_ga_days)}
                  </Text>
                </Box>
              </>
            )}
            <Box height={1} backgroundColor="border" />
            <Box flexDirection="row" justifyContent="space-between" alignItems="center">
              <Text variant="bodySmall" color="textSecondary">Start Date (Day 0)</Text>
              <Text variant="bodySmall" weight="semibold" color="textPrimary">
                {user?.pregnancy_start_date ? formatDate(user.pregnancy_start_date, 'MMM d, yyyy') : 'Not set'}
              </Text>
            </Box>
            <Box height={1} backgroundColor="border" />
            <Box flexDirection="row" justifyContent="space-between" alignItems="center">
              <Text variant="bodySmall" color="textSecondary">Current Stage</Text>
              <Box
                backgroundColor="primaryLight"
                borderRadius="full"
                paddingHorizontal="s"
                paddingVertical="xs"
              >
                <Text
                  variant="caption"
                  weight="bold"
                  color="primaryDark"
                >
                  {isWaitingMode ? `Week ${gestationalLabel} · Waiting` : `Week ${gestationalLabel}`}
                </Text>
              </Box>
            </Box>
            <Box height={1} backgroundColor="border" />
            <Box flexDirection="row" justifyContent="space-between" alignItems="center">
              <Text variant="bodySmall" color="textSecondary">
                {isObLocked ? 'Confirmed Due Date' : 'Estimated Due Date'}
              </Text>
              <Text variant="bodySmall" weight="semibold" color="primaryDark">
                {dueDate ? formatDate(dueDate, 'MMMM d, yyyy') : '—'}
              </Text>
            </Box>
            {isWaitingMode && stillWaitingConfirmedAt && (
              <>
                <Box height={1} backgroundColor="border" />
                <Box flexDirection="row" justifyContent="space-between" alignItems="center">
                  <Text variant="bodySmall" color="textSecondary">Waiting Status</Text>
                  <Text variant="caption" weight="semibold" color="primaryDark">
                    Confirmed still waiting
                  </Text>
                </Box>
              </>
            )}
          </Box>

          <Button
            title="Update Due Date / OB-Lock"
            onPress={handleOpenDatePicker}
            variant="outline"
            size="sm"
          />

          <Box marginTop="m" gap="s">
            <Text variant="label" color="textSecondary">Babies in this pregnancy</Text>
            <Box flexDirection="row" gap="s">
              {([
                { count: 1 as const, label: 'Singleton' },
                { count: 2 as const, label: 'Twins' },
                { count: 3 as const, label: 'Triplets' },
              ]).map((opt) => {
                const selected = babyCount === opt.count;
                return (
                  <Touchable key={opt.count} style={{ flex: 1 }} flex={1} onPress={() => handleSetBabyCount(opt.count)}>
                    <Box
                      alignItems="center"
                      paddingVertical="xs"
                      borderRadius="full"
                      borderWidth={1}
                      backgroundColor={selected ? 'primary' : 'warmSurfaceSoft'}
                      borderColor={selected ? 'primary' : 'border'}
                    >
                      <Text variant="caption" weight="semibold" color={selected ? 'textInverse' : 'textSecondary'}>
                        {opt.label}
                      </Text>
                    </Box>
                  </Touchable>
                );
              })}
            </Box>

            {babyCount >= 2 && (
              <Box gap="s" marginTop="s">
                <Text variant="label" color="textSecondary">Baby names or labels (optional)</Text>
                {defaultBabyLabels(babyCount).map((fallback, index) => (
                  <Input
                    key={fallback}
                    label={fallback}
                    placeholder={`e.g. ${fallback}`}
                    value={babyLabelsDraft[index] === fallback ? '' : (babyLabelsDraft[index] ?? '')}
                    onChangeText={(text) => {
                      setBabyLabelsDraft((prev) => {
                        const next = [...defaultBabyLabels(babyCount)];
                        for (let i = 0; i < next.length; i += 1) {
                          if (prev[i]) next[i] = prev[i];
                        }
                        next[index] = text;
                        return next;
                      });
                    }}
                    maxLength={24}
                  />
                ))}
                <Button
                  title="Save Baby Names"
                  onPress={handleSaveBabyLabels}
                  loading={isSavingBabyLabels}
                  variant="outline"
                  size="sm"
                />
              </Box>
            )}

            <Text variant="label" color="textSecondary" marginTop="s">Size Display Style</Text>
            <Box flexDirection="row" gap="s">
              {([
                { value: 'clinical' as SizeDisplayMode, label: 'Clinical (cm / g)' },
                { value: 'comparison' as SizeDisplayMode, label: 'Size comparison' },
              ]).map((opt) => {
                const selected = sizeDisplayMode === opt.value;
                return (
                  <Touchable
                    key={opt.value}
                    style={{ flex: 1 }}
                    flex={1}
                    onPress={() => handleUpdateProfileField({ size_display_mode: opt.value })}
                  >
                    <Box
                      alignItems="center"
                      paddingVertical="xs"
                      borderRadius="full"
                      borderWidth={1}
                      backgroundColor={selected ? 'primary' : 'warmSurfaceSoft'}
                      borderColor={selected ? 'primary' : 'border'}
                    >
                      <Text variant="caption" weight="semibold" color={selected ? 'textInverse' : 'textSecondary'}>
                        {opt.label}
                      </Text>
                    </Box>
                  </Touchable>
                );
              })}
            </Box>
          </Box>
        </Card>

        {/* Conditions & Measurements Card */}
        <Card variant="elevated" style={styles.card}>
          <Text variant="h3" color="textPrimary" marginBottom="xs">
            Health Tracking Preferences
          </Text>
          <Text variant="caption" color="textMuted" marginBottom="m">
            Conditions, glucose units, and pre-pregnancy baseline for weight curves
          </Text>

          <Box flexDirection="row" alignItems="center" justifyContent="space-between" marginBottom="m">
            <Text variant="bodySmall" color="textPrimary">Glucose Unit</Text>
            <Box flexDirection="row" gap="s">
              {(['mg/dL', 'mmol/L'] as GlucoseUnit[]).map((unit) => {
                const selected = (user?.glucose_unit ?? 'mg/dL') === unit;
                return (
                  <Touchable key={unit} onPress={() => handleUpdateProfileField({ glucose_unit: unit })}>
                    <Box
                      paddingHorizontal="m"
                      paddingVertical="xs"
                      borderRadius="full"
                      borderWidth={1}
                      backgroundColor={selected ? 'primary' : 'warmSurfaceSoft'}
                      borderColor={selected ? 'primary' : 'border'}
                    >
                      <Text variant="caption" weight="semibold" color={selected ? 'textInverse' : 'textSecondary'}>
                        {unit}
                      </Text>
                    </Box>
                  </Touchable>
                );
              })}
            </Box>
          </Box>

          <Text variant="label" color="textSecondary" marginBottom="xs">Conditions Noted</Text>
          <Box flexDirection="row" flexWrap="wrap" gap="xs" marginBottom="m">
            {HEALTH_CONDITIONS.filter((c) => c !== 'None of the above').map((condition) => {
              const selected = (user?.health_conditions ?? []).includes(condition);
              return (
                <Touchable key={condition} onPress={() => handleToggleCondition(condition)}>
                  <Box
                    paddingHorizontal="s"
                    paddingVertical="xs"
                    borderRadius="full"
                    borderWidth={1}
                    backgroundColor={selected ? 'primaryLight' : 'warmSurfaceSoft'}
                    borderColor={selected ? 'primary' : 'border'}
                  >
                    <Text variant="caption" color={selected ? 'primaryDark' : 'textSecondary'}>
                      {condition}
                    </Text>
                  </Box>
                </Touchable>
              );
            })}
          </Box>

          <Box flexDirection="row" gap="s" marginBottom="s">
            <Box flex={1}>
              <Input
                label={`Pre-preg. weight (${weightUnit})`}
                placeholder="Optional"
                value={preWeightDraft}
                onChangeText={setPreWeightDraft}
                keyboardType="decimal-pad"
              />
            </Box>
            <Box flex={1}>
              <Input
                label="Height (cm)"
                placeholder="Optional"
                value={heightDraft}
                onChangeText={setHeightDraft}
                keyboardType="numeric"
              />
            </Box>
          </Box>
          <Button
            title="Save Baseline"
            onPress={handleSaveBaseline}
            loading={isSavingBaseline}
            variant="outline"
            size="sm"
          />
        </Card>

        {/* Pregnancy Status & Archive History */}
        <Card variant="elevated" style={styles.card}>
          <Text variant="h3" color="textPrimary" marginBottom="xs">
            Journey Status & History
          </Text>
          <Text variant="caption" color="textMuted" marginBottom="m">
            {isPausedLoss
              ? 'Your pregnancy timeline is paused. Previous records remain exportable and deletable below.'
              : 'Pause gently if you experience a loss, while keeping past records exportable and under your control.'}
          </Text>

          <Box gap="s" marginBottom={archivedPregnancies.length ? 'm' : undefined}>
            {!isPausedLoss ? (
              <Button
                title="Pause After Pregnancy Loss"
                onPress={handlePauseForLoss}
                loading={isUpdatingStatus}
                variant="outline"
                size="sm"
              />
            ) : (
              <Button
                title="Start a New Journey"
                onPress={openNewJourney}
                loading={isUpdatingStatus}
                variant="primary"
                size="sm"
              />
            )}
          </Box>

          {archivedPregnancies.length > 0 && (
            <Box gap="s" borderTopWidth={1} borderColor="border" paddingTop="m">
              <Text variant="label" color="textSecondary">Previous Pregnancies</Text>
              {archivedPregnancies.map((item) => (
                <Box
                  key={item.id}
                  backgroundColor="mainBackground"
                  borderRadius="m"
                  padding="m"
                  borderWidth={1}
                  borderColor="border"
                >
                  <Text variant="bodySmall" weight="semibold" color="textPrimary">
                    {item.label}
                  </Text>
                  <Text variant="caption" color="textMuted" marginBottom="s">
                    {item.status === 'paused_loss' ? 'Paused after loss' : 'Archived'} · Ended {formatDate(item.ended_at, 'MMM d, yyyy')}
                  </Text>
                  <Box flexDirection="row" gap="s">
                    <Box flex={1}>
                      <Button title="Export" onPress={() => handleExportArchive(item)} variant="outline" size="sm" />
                    </Box>
                    <Box flex={1}>
                      <Button title="Delete" onPress={() => handleDeleteArchive(item)} variant="danger" size="sm" />
                    </Box>
                  </Box>
                </Box>
              ))}
            </Box>
          )}
        </Card>

        {/* Weight Unit Card */}
        <Card variant="elevated" style={styles.card}>
          <Box flexDirection="row" alignItems="center" justifyContent="space-between">
            <Box flex={1} marginRight="m">
              <Text variant="h3" color="textPrimary">
                Weight Unit
              </Text>
              <Text variant="caption" color="textMuted">
                Used for weight logs and averages
              </Text>
            </Box>
            <Box flexDirection="row" gap="s">
              {(['kg', 'lbs'] as const).map((unit) => {
                const selected = weightUnit === unit;
                return (
                  <Touchable
                    key={unit}
                    onPress={() => setWeightUnit(unit)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={unit === 'kg' ? 'Kilograms' : 'Pounds'}
                  >
                    <Box
                      paddingHorizontal="m"
                      paddingVertical="xs"
                      borderRadius="full"
                      borderWidth={1}
                      backgroundColor={selected ? 'primary' : 'warmSurfaceSoft'}
                      borderColor={selected ? 'primary' : 'border'}
                    >
                      <Text variant="label" color={selected ? 'textInverse' : 'textSecondary'}>
                        {unit}
                      </Text>
                    </Box>
                  </Touchable>
                );
              })}
            </Box>
          </Box>
        </Card>

        {/* Profile Details Card */}
        <Card variant="elevated" style={styles.card}>
          <Box flexDirection="row" alignItems="center" marginBottom="m">
            <Box
              width={34}
              height={34}
              borderRadius="full"
              backgroundColor="warmSurfaceSoft"
              alignItems="center"
              justifyContent="center"
              marginRight="s"
            >
              <UserIcon size={18} color={theme.colors.primary} weight="fill" />
            </Box>
            <Box>
              <Text variant="h3" color="textPrimary">
                Account Profile
              </Text>
              <Text variant="caption" color="textMuted">
                Your personal details
              </Text>
            </Box>
          </Box>

          <Box gap="m">
            {isEditingName ? (
              <Box>
                <Input
                  label="First Name"
                  value={firstName}
                  onChangeText={setFirstName}
                  autoFocus
                />
                <Box flexDirection="row" gap="s" marginTop="s">
                  <Box flex={1}>
                    <Button
                      title="Cancel"
                      onPress={() => setIsEditingName(false)}
                      variant="ghost"
                      size="sm"
                    />
                  </Box>
                  <Box flex={1}>
                    <Button
                      title="Save"
                      onPress={handleSaveName}
                      loading={isSavingName}
                      variant="primary"
                      size="sm"
                    />
                  </Box>
                </Box>
              </Box>
            ) : (
              <Box
                backgroundColor="mainBackground"
                borderRadius="l"
                padding="m"
                borderWidth={1}
                borderColor="border"
                flexDirection="row"
                justifyContent="space-between"
                alignItems="center"
              >
                <Box>
                  <Text variant="caption" color="textMuted">First Name</Text>
                  <Text variant="body" weight="semibold" color="textPrimary">
                    {user?.first_name?.trim() || 'Not set'}
                  </Text>
                </Box>
                <Touchable onPress={() => setIsEditingName(true)}>
                  <Box
                    backgroundColor="warmSurfaceSoft"
                    paddingHorizontal="m"
                    paddingVertical="xs"
                    borderRadius="full"
                    borderWidth={1}
                    borderColor="border"
                  >
                    <Text variant="caption" color="primary" weight="semibold">
                      Edit Name
                    </Text>
                  </Box>
                </Touchable>
              </Box>
            )}

            <Box
              backgroundColor="mainBackground"
              borderRadius="l"
              padding="m"
              borderWidth={1}
              borderColor="border"
            >
              <Text variant="caption" color="textMuted">Account Email</Text>
              <Text variant="body" weight="regular" color="textPrimary" marginTop="xs">
                {user?.email ?? '—'}
              </Text>
            </Box>
          </Box>
        </Card>

        {/* Security & Sign-In Card */}
        <Card variant="elevated" style={styles.card}>
          <Box flexDirection="row" alignItems="center" marginBottom="m">
            <Box
              width={34}
              height={34}
              borderRadius="full"
              backgroundColor="warmSurfaceSoft"
              alignItems="center"
              justifyContent="center"
              marginRight="s"
            >
              {biometricStatus?.kind === 'face' ? (
                <ScanSmileyIcon size={18} color={theme.colors.primary} weight="fill" />
              ) : (
                <FingerprintIcon size={18} color={theme.colors.primary} weight="fill" />
              )}
            </Box>
            <Box flex={1}>
              <Text variant="h3" color="textPrimary">
                Security & Sign-In
              </Text>
              <Text variant="caption" color="textMuted">
                Quick sign-in with {biometricStatus?.available ? biometricStatus.label : 'Face ID or Touch ID'}
              </Text>
            </Box>
          </Box>

          <Box
            backgroundColor="mainBackground"
            borderRadius="l"
            padding="m"
            borderWidth={1}
            borderColor="border"
            flexDirection="row"
            justifyContent="space-between"
            alignItems="center"
          >
            <Box flex={1} marginRight="m">
              <Text variant="bodySmall" weight="semibold" color="textPrimary">
                {biometricStatus?.available
                  ? `Sign in with ${biometricStatus.label}`
                  : 'Biometric Sign-In'}
              </Text>
              <Text variant="caption" color="textMuted" marginTop="xs">
                {!biometricStatus?.available
                  ? 'Set up Face ID or Touch ID in your device settings to use biometric sign-in.'
                  : biometricEnabled
                    ? `Use ${biometricStatus.label} to sign back in after signing out.`
                    : `Enable ${biometricStatus.label} for faster sign-in on this device.`}
              </Text>
            </Box>
            <Switch
              value={biometricEnabled}
              onValueChange={handleToggleBiometrics}
              disabled={!biometricStatus?.available || isEnablingBiometrics}
              trackColor={{ true: theme.colors.primary, false: theme.colors.switchTrackOff }}
              thumbColor={theme.colors.white}
              accessibilityLabel={`Sign in with ${biometricStatus?.available ? biometricStatus.label : 'Biometrics'}`}
            />
          </Box>

          {showBiometricPasswordForm && (
            <Box marginTop="m">
              <Input
                label="Confirm Password"
                placeholder="Enter your password"
                value={biometricPassword}
                onChangeText={setBiometricPassword}
                error={biometricPasswordError ?? undefined}
                secureTextEntry
                textContentType="password"
                autoComplete="password"
                editable={!isEnablingBiometrics}
                leftIcon={<LockIcon size={20} color={theme.colors.textMuted} />}
              />
              <Box flexDirection="row" gap="s">
                <Box flex={1}>
                  <Button
                    title="Cancel"
                    onPress={() => {
                      setShowBiometricPasswordForm(false);
                      setBiometricPassword('');
                      setBiometricPasswordError(null);
                    }}
                    variant="ghost"
                    size="sm"
                    disabled={isEnablingBiometrics}
                  />
                </Box>
                <Box flex={1}>
                  <Button
                    title="Verify & Enable"
                    onPress={handleConfirmBiometricPassword}
                    loading={isEnablingBiometrics}
                    variant="primary"
                    size="sm"
                  />
                </Box>
              </Box>
            </Box>
          )}
        </Card>

        {/* Subscription Card */}
        <Card variant="elevated" style={styles.card}>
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
            <Box>
              <Text variant="h3" color="textPrimary">
                Subscription Plan
              </Text>
              <Text variant="caption" color="textMuted">
                Unlock unlimited AI companion & meal scanning
              </Text>
            </Box>
          </Box>

          <Box
            backgroundColor="mainBackground"
            borderRadius="l"
            padding="m"
            borderWidth={1}
            borderColor="border"
            flexDirection="row"
            justifyContent="space-between"
            alignItems="center"
            marginBottom="m"
          >
            <Box>
              <Text variant="caption" color="textMuted">Current Status</Text>
              <Text variant="body" weight="bold" color="textPrimary" marginTop="xs">
                {tier === 'premium' ? 'Nurture+ Pro Member' : 'Standard Free Tier'}
              </Text>
            </Box>
            <Box
              backgroundColor={tier === 'premium' ? 'premiumSoft' : 'warmSurfaceSoft'}
              borderRadius="full"
              paddingHorizontal="m"
              paddingVertical="xs"
            >
              <Text
                variant="micro"
                weight="bold"
                color={tier === 'premium' ? 'premium' : 'textSecondary'}
              >
                {tier === 'premium' ? 'ACTIVE PRO' : 'FREE'}
              </Text>
            </Box>
          </Box>

          <Button
            title={tier === 'premium' ? 'Manage Subscription' : 'Upgrade to Pro'}
            onPress={() => router.push('/(modals)/paywall')}
            variant={tier === 'premium' ? 'outline' : 'primary'}
            size="sm"
          />
        </Card>

        {/* Legal, Privacy & Data Card */}
        <Card variant="elevated" style={styles.card}>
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
              <ScalesIcon size={18} color={theme.colors.primary} weight="fill" />
            </Box>
            <Box>
              <Text variant="h3" color="textPrimary">
                Privacy, Legal & Data
              </Text>
              <Text variant="caption" color="textMuted">
                Policies, disclaimers & data portability
              </Text>
            </Box>
          </Box>

          <Box gap="s" marginBottom="m">
            <Button
              title="Reminders & Insights"
              onPress={() => router.push('/(modals)/reminders')}
              variant="outline"
              size="sm"
            />
            <Button
              title="Export My Data (JSON)"
              onPress={handleExportData}
              loading={isExporting}
              variant="outline"
              size="sm"
            />
          </Box>

          <Box gap="xs">
            {[
              { label: 'Terms of Service', doc: 'terms' },
              { label: 'Privacy Policy', doc: 'privacy' },
              { label: 'Medical & AI Disclaimer', doc: 'disclaimer' },
              { label: 'Open Source Licenses', doc: 'licenses' },
            ].map((item) => (
              <Touchable
                key={item.doc}
                onPress={() => router.push(`/(modals)/legal?doc=${item.doc}`)}
              >
                <Box
                  backgroundColor="mainBackground"
                  borderRadius="m"
                  paddingHorizontal="m"
                  paddingVertical="s"
                  borderWidth={1}
                  borderColor="border"
                  flexDirection="row"
                  justifyContent="space-between"
                  alignItems="center"
                >
                  <Text variant="bodySmall" color="textPrimary" weight="semibold">
                    {item.label}
                  </Text>
                  <ExportIcon size={15} color={theme.colors.textMuted} />
                </Box>
              </Touchable>
            ))}
          </Box>
        </Card>

        {/* Account Actions */}
        <Box marginTop="s" gap="s">
          <Button
            title="Sign Out"
            onPress={async () => {
              await signOut();
              router.replace('/(auth)/login');
            }}
            variant="ghost"
          />
          <Button
            title="Delete Account"
            onPress={handleDeleteAccount}
            variant="danger"
          />
        </Box>
      </ScrollView>

      {/* Date Picker Modal */}
      <Modal
        visible={datingSheet !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setDatingSheet(null)}
      >
        <Box flex={1} backgroundColor="overlay" justifyContent="flex-end">
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setDatingSheet(null)}
          />

          <Box
            backgroundColor="surfaceElevated"
            borderTopLeftRadius="2xl"
            borderTopRightRadius="2xl"
            padding="l"
            maxHeight="85%"
            style={styles.sheetContent}
          >
            {/* Sheet Handle */}
            <Box alignItems="center" marginBottom="m">
              <Box width={36} height={4} borderRadius="full" backgroundColor="border" />
            </Box>

            <Box flexDirection="row" justifyContent="space-between" alignItems="center" marginBottom="m">
              <Box>
                <Text variant="h3" color="textPrimary">
                  {datingSheet === 'new_journey' ? 'Start a New Journey' : 'Due Date & OB-Lock'}
                </Text>
                <Text variant="caption" color="textMuted">
                  {datingSheet === 'new_journey'
                    ? 'Choose the dates for this pregnancy'
                    : 'Lock a doctor-confirmed date or ultrasound scan'}
                </Text>
              </Box>
              <CloseButton
                onPress={() => setDatingSheet(null)}
                accessibilityLabel="Close due date and OB-Lock picker"
              />
            </Box>

            <ScrollView showsVerticalScrollIndicator={false}>
              {datingSheet === 'new_journey' && (
                <Text variant="bodySmall" color="textSecondary" marginBottom="m">
                  {archivedPregnancies.some((row) => row.pregnancy_start_date === user?.pregnancy_start_date)
                    ? 'Your current logs will be cleared. A copy stays under Previous Pregnancies, where you can export or delete it.'
                    : 'Your current logs will be permanently deleted. There is no saved copy under Previous Pregnancies.'}
                </Text>
              )}
              <DatingMethodSelector
                value={datingDraft}
                onChange={setDatingDraft}
              />

              <Box flexDirection="row" gap="m" marginTop="l" marginBottom="m">
                <Box flex={1}>
                  <Button
                    title="Cancel"
                    onPress={() => setDatingSheet(null)}
                    variant="ghost"
                  />
                </Box>
                <Box flex={1}>
                  <Button
                    title={datingSheet === 'new_journey' ? 'Start Fresh' : 'Save'}
                    onPress={datingSheet === 'new_journey' ? handleStartNewPregnancy : handleSaveStartDate}
                    loading={isSavingDate || isUpdatingStatus}
                    variant="primary"
                  />
                </Box>
              </Box>
            </ScrollView>
          </Box>
        </Box>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
  },
  sheetContent: {
    shadowColor: appTheme.colors.shadow,
    shadowOpacity: 0.15,
    shadowOffset: { width: 0, height: -4 },
    shadowRadius: 16,
    elevation: 10,
  },
});
