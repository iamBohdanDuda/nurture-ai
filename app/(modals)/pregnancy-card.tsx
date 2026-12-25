import React, { useState } from 'react';
import { Image, Share, Alert, Modal, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@shopify/restyle';
import { FirstAidIcon, IdentificationCardIcon, LockIcon, SparkleIcon } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import { Screen } from '@/components/layout/Screen';
import { ModalHeader } from '@/components/layout/ModalHeader';
import { CloseButton } from '@/components/layout/CloseButton';
import { Box, Text, Card } from '@/theme/restyleComponents';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Touchable } from '@/components/primitives/Touchable';
import { useAuthStore } from '@/stores/authStore';
import { usePregnancyWeek } from '@/hooks/usePregnancyWeek';
import { authService } from '@/features/auth/services/authService';
import { getWeekInfo } from '@/utils/pregnancy';
import { formatTrimesterLabel, getDueDateWeekRange } from '@/utils/date';
import { type Theme } from '@/theme/theme';

export default function PregnancyCardScreen() {
  const theme = useTheme<Theme>();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const avatarUri = useAuthStore((s) => s.avatarUri);
  const {
    currentWeek,
    gestationalLabel,
    dueDate,
    trimester,
    daysRemaining,
    daysPastDue,
    isWaitingMode,
    isObLocked,
    datingSource,
    babyCount,
    babyLabels,
    isMultiple,
    expectedDeliveryWindow,
    sizeDisplayMode,
    isPausedLoss,
  } = usePregnancyWeek();
  const cardName = isPausedLoss ? 'Health Card' : 'Pregnancy Card';
  const weekInfo = getWeekInfo(currentWeek);

  const dueWeekText = dueDate
    ? getDueDateWeekRange(dueDate, { isDueDate: true })
    : 'Not set';
  const trimesterLabel = formatTrimesterLabel(trimester);
  const statusValue = isWaitingMode
    ? daysPastDue > 0
      ? `${daysPastDue} days past due date`
      : `Past ${expectedDeliveryWindow.label}`
    : daysRemaining === 0
    ? 'Due date'
    : `${daysRemaining} Days`;
  const datingLabel =
    datingSource === 'doctor_edd'
      ? 'Doctor-Confirmed (OB-Lock)'
      : datingSource === 'ultrasound'
      ? isObLocked
        ? 'Ultrasound (OB-Lock)'
        : 'Ultrasound'
      : 'Last Period (LMP)';

  const passIdSlug = user?.id
    ? `NURTURE-PASS-${user.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase()}-2026`
    : 'NURTURE-PASS-8849-2026';

  const [bloodType, setBloodType] = useState(user?.blood_type ?? '');
  const [emergencyPhone, setEmergencyPhone] = useState(user?.emergency_contact ?? '');
  const [medicalNotes, setMedicalNotes] = useState(user?.medical_notes ?? '');
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const openEditor = () => {
    // Start from what is saved, not from edits abandoned last time.
    setBloodType(user?.blood_type ?? '');
    setEmergencyPhone(user?.emergency_contact ?? '');
    setMedicalNotes(user?.medical_notes ?? '');
    setIsEditing(true);
  };

  const handleSaveHealthInfo = async () => {
    if (!user?.id) return;
    setIsSaving(true);
    try {
      const updated = await authService.updateUserProfile(user.id, {
        blood_type: bloodType || null,
        emergency_contact: emergencyPhone || null,
        medical_notes: medicalNotes.trim() || null,
      });
      setUser(updated);
      setIsEditing(false);
      Alert.alert('Saved', 'Your health details have been updated.');
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Failed to update health info');
    } finally {
      setIsSaving(false);
    }
  };

  const handleShareCard = async () => {
    try {
      const sizeLine =
        sizeDisplayMode === 'comparison'
          ? `${weekInfo.comparisonName} (${weekInfo.babyLength} ${weekInfo.lengthBasis.toUpperCase()}, ${weekInfo.babyWeight})`
          : `${weekInfo.babyLength} ${weekInfo.lengthBasis.toUpperCase()}, ${weekInfo.babyWeight}`;
      const pregnancyLines = isPausedLoss
        ? ''
        : `Status: Week ${gestationalLabel} (${trimesterLabel})\n` +
          `Babies: ${babyCount} (${babyLabels.join(', ')})\n` +
          `Dating: ${datingLabel}\n` +
          `Estimated Size: ${sizeLine}\n` +
          `${isMultiple ? `Typical Delivery Window: ${expectedDeliveryWindow.label}\n` : ''}` +
          `Expected Due Week: ${dueWeekText}\n` +
          `${isWaitingMode ? 'Waiting Status' : 'Days Remaining'}: ${statusValue}\n`;
      const shareMessage = `NurtureAI Digital ${cardName}\n\n` +
        `Name: ${user?.first_name?.trim() || 'Not set'}\n` +
        pregnancyLines +
        `Blood Type: ${user?.blood_type ?? 'Not set'}\n` +
        `Emergency Contact: ${user?.emergency_contact ?? 'Not set'}\n` +
        `${user?.medical_notes?.trim() ? `Allergies & Notes: ${user.medical_notes.trim()}\n` : ''}` +
        `\nLogged with NurtureAI`;

      await Share.share({
        message: shareMessage,
        title: `${user?.first_name?.trim() ? `${user.first_name.trim()}'s ` : ''}${cardName}`,
      });
    } catch (err) {
      console.warn('Share error:', err);
    }
  };

  return (
    <Screen scrollable={false} padded={false} safeTop={false} hasTabBar={false} backgroundColor="mainBackground">
      <ModalHeader
        title={cardName}
        icon={IdentificationCardIcon}
        onClose={() => router.back()}
        closeLabel="Close card"
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ padding: 16, paddingBottom: Math.max(insets.bottom + 24, 32) }}
      >
      {/* Premium Digital Health Pass Container */}
      <Box
        borderRadius="2xl"
        padding="l"
        marginBottom="l"
        style={{
          backgroundColor: theme.colors.primaryDark,
          shadowColor: theme.colors.shadow,
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.2,
          shadowRadius: 18,
          elevation: 6,
        }}
      >
        {/* Pass Top Banner */}
        <Box flexDirection="row" justifyContent="space-between" alignItems="center" marginBottom="m">
          <Box flexDirection="row" alignItems="center">
            <SparkleIcon size={18} color={theme.colors.premiumSoft} weight="fill" style={{ marginRight: 6 }} />
            <Text variant="overline" color="white" weight="bold">
              NURTURE WELLNESS CARD
            </Text>
          </Box>
          <Box
            backgroundColor="onPrimaryOverlay"
            borderRadius="full"
            paddingHorizontal="m"
            paddingVertical="xs"
          >
            <Text variant="micro" color="textInverse" weight="bold">
              {isPausedLoss ? 'PAUSED' : 'ACTIVE'}
            </Text>
          </Box>
        </Box>

        {/* Profile Info Section */}
        <Box flexDirection="row" alignItems="center" marginBottom="l">
          <Box
            width={64}
            height={64}
            borderRadius="full"
            backgroundColor="white"
            alignItems="center"
            justifyContent="center"
            marginRight="m"
            overflow="hidden"
            borderWidth={2}
            borderColor="white"
          >
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={{ width: 64, height: 64, borderRadius: 32 }} />
            ) : (
              <Text variant="h2" color="primary" weight="bold">
                {user?.first_name ? user.first_name.charAt(0).toUpperCase() : 'M'}
              </Text>
            )}
          </Box>

          <Box flex={1}>
            <Text variant="h2" color="white" weight="bold">
              {user?.first_name?.trim() || cardName}
            </Text>
            <Text variant="bodySmall" color="onPrimaryMuted">
              {user?.email ?? ''}
            </Text>
          </Box>
        </Box>

        {/* Key Metrics Grid */}
        {!isPausedLoss && (
          <Box
            backgroundColor="white"
            borderRadius="xl"
            padding="m"
            marginBottom="m"
            borderWidth={1}
            borderColor="border"
          >
            <Box flexDirection="row" justifyContent="space-between" marginBottom="m">
              <Box flex={1}>
                <Text variant="overline">CURRENT WEEK</Text>
                <Text variant="h2" color="primary">Week {gestationalLabel}</Text>
              </Box>

              <Box flex={1} alignItems="flex-end">
                <Text variant="overline">TRIMESTER</Text>
                <Text variant="h3" color="textPrimary">{trimesterLabel}</Text>
              </Box>
            </Box>

            <Box height={1} backgroundColor="border" marginBottom="m" />

            <Box flexDirection="row" justifyContent="space-between" marginBottom="m">
              <Box flex={1}>
                <Text variant="overline">{isMultiple ? 'EST. SIZE (EACH)' : 'ESTIMATED SIZE'}</Text>
                <Text variant="bodySmall" weight="bold" color="textPrimary">
                  {sizeDisplayMode === 'comparison'
                    ? weekInfo.comparisonName
                    : `${weekInfo.babyLength} · ${weekInfo.babyWeight}`}
                </Text>
              </Box>

              <Box flex={1} alignItems="flex-end">
                <Text variant="overline">{isWaitingMode ? 'STATUS' : 'DAYS REMAINING'}</Text>
                <Text variant="bodySmall" weight="bold" color="primaryDark">
                  {statusValue}
                </Text>
              </Box>
            </Box>

            <Box height={1} backgroundColor="border" marginBottom="m" />

            <Box flexDirection="row" justifyContent="space-between" alignItems="center">
              <Box flex={1}>
                <Text variant="overline">{isObLocked ? 'CONFIRMED DUE WEEK' : 'EXPECTED DUE WEEK'}</Text>
                <Text variant="bodySmall" weight="bold" color="primaryDark">
                  {dueWeekText}
                </Text>
              </Box>
              {isObLocked && (
                <Box
                  flexDirection="row"
                  alignItems="center"
                  gap="xs"
                  backgroundColor="primaryLight"
                  paddingHorizontal="s"
                  paddingVertical="xs"
                  borderRadius="full"
                >
                  <LockIcon size={11} color={theme.colors.primary} weight="fill" />
                  <Text variant="micro" weight="bold" color="primaryDark">
                    OB-LOCK
                  </Text>
                </Box>
              )}
            </Box>
          </Box>
        )}

        {/* Pass ID QR Code Container */}
        <Box alignItems="center" marginTop="s">
          <Box
            backgroundColor="white"
            padding="s"
            borderRadius="l"
            alignItems="center"
            justifyContent="center"
            style={{
              shadowColor: theme.colors.shadow,
              shadowOpacity: 0.12,
              shadowOffset: { width: 0, height: 3 },
              shadowRadius: 8,
              elevation: 4,
            }}
          >
            <QRCode
              value={passIdSlug}
              size={96}
              color={theme.colors.primaryDark}
              backgroundColor={theme.colors.white}
            />
          </Box>
          <Text
            variant="overline"
            weight="bold"
            color="textInverse"
            style={{ marginTop: 10 }}
          >
            PASS ID: {passIdSlug}
          </Text>
          <Text variant="micro" weight="regular" color="onPrimaryMuted" style={{ marginTop: 2 }}>
            Personal summary card (not a medical record)
          </Text>
        </Box>
      </Box>

      {/* Additional Health Details Card */}
      <Card variant="elevated" marginBottom="l" padding="m" style={{ borderRadius: 24 }}>
        <Box flexDirection="row" alignItems="center" justifyContent="space-between" marginBottom="s">
          <Box flexDirection="row" alignItems="center">
            <FirstAidIcon size={18} color={theme.colors.primary} weight="fill" />
            <Text variant="h3" marginLeft="s">Medical & Emergency Info</Text>
          </Box>
          <Touchable onPress={openEditor}>
            <Text variant="caption" color="primary" weight="semibold">
              Edit
            </Text>
          </Touchable>
        </Box>

        <Box gap="s">
          <Box flexDirection="row" justifyContent="space-between" alignItems="center" paddingVertical="xs">
            <Text variant="bodySmall" color="textSecondary">Blood Type:</Text>
            <Text variant="bodySmall" weight="bold">{user?.blood_type ?? 'Not set'}</Text>
          </Box>

          <Box flexDirection="row" justifyContent="space-between" alignItems="center" paddingVertical="xs">
            <Text variant="bodySmall" color="textSecondary">Emergency Contact:</Text>
            <Text variant="bodySmall" weight="bold">{user?.emergency_contact ?? 'Not set'}</Text>
          </Box>

          <Box paddingVertical="xs" gap="xs">
            <Text variant="bodySmall" color="textSecondary">Allergies & Medical Notes:</Text>
            <Text variant="bodySmall" color={user?.medical_notes?.trim() ? 'textPrimary' : 'textMuted'} weight={user?.medical_notes?.trim() ? 'medium' : 'regular'}>
              {user?.medical_notes?.trim() || 'Not set'}
            </Text>
          </Box>
        </Box>
      </Card>

      {/* Share & Actions */}
      <Box gap="m" marginBottom="xl">
        <Button
          title="Share Pregnancy Card"
          onPress={handleShareCard}
          variant="primary"
          size="lg"
        />
        <Button
          title="Close Pass"
          onPress={() => router.back()}
          variant="ghost"
        />
      </Box>

      {/* Edit Health Details Modal */}
      <Modal visible={isEditing} animationType="slide" transparent onRequestClose={() => setIsEditing(false)}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Box flex={1} backgroundColor="overlay" justifyContent="flex-end">
            <ScrollView
              keyboardShouldPersistTaps="handled"
              bounces={false}
              style={{ flexGrow: 0, maxHeight: '85%' }}
            >
              <Box
                backgroundColor="primaryBackground"
                borderTopLeftRadius="xl"
                borderTopRightRadius="xl"
                padding="l"
              >
                <Box flexDirection="row" justifyContent="space-between" alignItems="center" marginBottom="m">
                  <Text variant="h3">Edit Health Details</Text>
                  <CloseButton
                    onPress={() => setIsEditing(false)}
                    accessibilityLabel="Close edit health details"
                  />
                </Box>

                <Text variant="label" marginBottom="xs" color="textSecondary">
                  Select Blood Type
                </Text>
                <Box flexDirection="row" flexWrap="wrap" gap="xs" marginBottom="m">
                  {['O+', 'A+', 'B+', 'AB+', 'O-', 'A-', 'B-', 'AB-'].map((bt) => {
                    const isSelected = bloodType === bt;
                    return (
                      <Touchable
                        key={bt}
                        onPress={() => setBloodType(isSelected ? '' : bt)}
                        accessibilityState={{ selected: isSelected }}
                      >
                        <Box
                          backgroundColor={isSelected ? 'primary' : 'inputBackground'}
                          borderRadius="s"
                          paddingHorizontal="m"
                          paddingVertical="s"
                        >
                          <Text variant="bodySmall" color={isSelected ? 'textInverse' : 'textPrimary'}>
                            {bt}
                          </Text>
                        </Box>
                      </Touchable>
                    );
                  })}
                </Box>

                <Input
                  label="Emergency Contact Phone"
                  placeholder="e.g. +1 (555) 019-2831"
                  value={emergencyPhone}
                  onChangeText={setEmergencyPhone}
                  keyboardType="phone-pad"
                />

                <Box marginTop="m">
                  <Input
                    label="Allergies & Medical Notes (optional)"
                    placeholder="e.g. Penicillin allergy, asthma, Rh-negative, medications"
                    value={medicalNotes}
                    onChangeText={setMedicalNotes}
                    multiline
                    numberOfLines={3}
                    maxLength={500}
                  />
                </Box>

                <Box marginTop="l" gap="s">
                  <Button
                    title="Save Changes"
                    onPress={handleSaveHealthInfo}
                    loading={isSaving}
                    variant="primary"
                  />
                  <Button
                    title="Cancel"
                    onPress={() => setIsEditing(false)}
                    variant="ghost"
                  />
                </Box>
              </Box>
            </ScrollView>
          </Box>
        </KeyboardAvoidingView>
      </Modal>
      </ScrollView>
    </Screen>
  );
}
