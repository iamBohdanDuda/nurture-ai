import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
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
import { CalendarPicker } from '@/components/ui/CalendarPicker';
import { Touchable } from '@/components/primitives/Touchable';
import { useAuthStore } from '@/stores/authStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { usePregnancyWeek } from '@/hooks/usePregnancyWeek';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { authService } from '@/features/auth/services/authService';
import { biometricAuthService, type BiometricStatus } from '@/features/auth/services/biometricAuthService';
import { formatDate } from '@/utils/date';
import { type Theme } from '@/theme/theme';

export default function SettingsScreen() {
  const theme = useTheme<Theme>();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const tier = useSubscriptionStore((s) => s.tier);
  const weightUnit = useTrackingStore((s) => s.weightUnit);
  const setWeightUnit = useTrackingStore((s) => s.setWeightUnit);
  const { currentWeek, dueDate } = usePregnancyWeek();
  const { signOut, deleteAccount } = useAuth();

  const [firstName, setFirstName] = useState(user?.first_name ?? '');
  const [isEditingName, setIsEditingName] = useState(false);
  const [isSavingName, setIsSavingName] = useState(false);

  // Calendar picker state
  const [showDatePicker, setShowDatePicker] = useState(false);
  const initialStartDate = user?.pregnancy_start_date ? new Date(user.pregnancy_start_date) : new Date();
  const [selectedDate, setSelectedDate] = useState<Date>(initialStartDate);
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
        remindersRes,
        notificationPreferencesRes,
        habitProposalsRes,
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
        supabase.from('reminders').select('*').eq('user_id', userId),
        supabase.from('notification_preferences').select('*').eq('user_id', userId).maybeSingle(),
        supabase.from('habit_proposals').select('*').eq('user_id', userId),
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
        },
        reminders: remindersRes.data ?? [],
        notification_preferences: notificationPreferencesRes.data ?? null,
        habit_proposals: habitProposalsRes.data ?? [],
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

  const handleSaveStartDate = async () => {
    if (!user?.id) return;
    try {
      setIsSavingDate(true);
      const formattedDate = format(selectedDate, 'yyyy-MM-dd');
      const updated = await authService.updateUserProfile(user.id, {
        pregnancy_start_date: formattedDate,
      });
      setUser(updated);
      setShowDatePicker(false);
      Alert.alert('Success', 'Pregnancy start date updated! Your due date and week progress have been recalculated.');
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Failed to update pregnancy date');
    } finally {
      setIsSavingDate(false);
    }
  };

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
              backgroundColor="accentLight"
              alignItems="center"
              justifyContent="center"
              marginRight="s"
            >
              <CalendarIcon size={18} color={theme.colors.accent} weight="fill" />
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
              <Text variant="bodySmall" color="textSecondary">Start Date</Text>
              <Text variant="bodySmall" weight="semibold" color="textPrimary">
                {user?.pregnancy_start_date ? formatDate(new Date(user.pregnancy_start_date), 'MMM d, yyyy') : 'Not set'}
              </Text>
            </Box>
            <Box height={1} backgroundColor="border" />
            <Box flexDirection="row" justifyContent="space-between" alignItems="center">
              <Text variant="bodySmall" color="textSecondary">Current Stage</Text>
              <Box
                backgroundColor="secondaryLight"
                borderRadius="full"
                paddingHorizontal="s"
                paddingVertical="xs"
              >
                <Text variant="caption" weight="bold" color="secondary">
                  Week {currentWeek}
                </Text>
              </Box>
            </Box>
            <Box height={1} backgroundColor="border" />
            <Box flexDirection="row" justifyContent="space-between" alignItems="center">
              <Text variant="bodySmall" color="textSecondary">Estimated Due Date</Text>
              <Text variant="bodySmall" weight="semibold" color="primaryDark">
                {dueDate ? formatDate(dueDate, 'MMMM d, yyyy') : '—'}
              </Text>
            </Box>
          </Box>

          <Button
            title="Update Pregnancy Start Date"
            onPress={() => setShowDatePicker(true)}
            variant="outline"
            size="sm"
          />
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
                    {user?.first_name ?? 'Mama'}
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
              trackColor={{ true: '#E06D8C', false: '#EAE2D5' }}
              thumbColor="#FFFFFF"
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
              backgroundColor="peachSubtle"
              alignItems="center"
              justifyContent="center"
              marginRight="s"
            >
              <SparkleIcon size={18} color={theme.colors.coral} weight="fill" />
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
              backgroundColor={tier === 'premium' ? 'accentLight' : 'secondaryLight'}
              borderRadius="full"
              paddingHorizontal="m"
              paddingVertical="xs"
            >
              <Text
                variant="micro"
                weight="bold"
                color={tier === 'premium' ? 'accent' : 'secondary'}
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
              backgroundColor="secondaryLight"
              alignItems="center"
              justifyContent="center"
              marginRight="s"
            >
              <ScalesIcon size={18} color={theme.colors.secondary} weight="fill" />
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
        visible={showDatePicker}
        animationType="slide"
        transparent
        onRequestClose={() => setShowDatePicker(false)}
      >
        <Box flex={1} backgroundColor="overlay" justifyContent="flex-end">
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setShowDatePicker(false)}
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
                <Text variant="h3" color="textPrimary">Select Start Date</Text>
                <Text variant="caption" color="textMuted">First day of last menstrual period</Text>
              </Box>
              <CloseButton
                onPress={() => setShowDatePicker(false)}
                accessibilityLabel="Close start date picker"
              />
            </Box>

            <ScrollView showsVerticalScrollIndicator={false}>
              <CalendarPicker
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
              />

              <Box flexDirection="row" gap="m" marginTop="l" marginBottom="m">
                <Box flex={1}>
                  <Button
                    title="Cancel"
                    onPress={() => setShowDatePicker(false)}
                    variant="ghost"
                  />
                </Box>
                <Box flex={1}>
                  <Button
                    title="Save Date"
                    onPress={handleSaveStartDate}
                    loading={isSavingDate}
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
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 10,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#F3E8EC',
  },
  sheetContent: {
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowOffset: { width: 0, height: -4 },
    shadowRadius: 16,
    elevation: 10,
  },
});
