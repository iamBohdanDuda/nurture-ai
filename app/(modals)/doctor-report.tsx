import React, { useMemo, useState } from 'react';
import { Alert, ScrollView, Share } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@shopify/restyle';
import { useQuery } from '@tanstack/react-query';
import { subDays } from 'date-fns';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { CheckIcon, FilePdfIcon, FileTextIcon } from 'phosphor-react-native';
import { Screen } from '@/components/layout/Screen';
import { ModalHeader } from '@/components/layout/ModalHeader';
import { Box, Card, Text } from '@/theme/restyleComponents';
import { Button } from '@/components/ui/Button';
import { Touchable } from '@/components/primitives/Touchable';
import { useAuthStore } from '@/stores/authStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { trackingService } from '@/features/tracking/services/trackingService';
import { usePregnancyWeek } from '@/hooks/usePregnancyWeek';
import {
  buildDoctorReportCsv,
  buildDoctorReportHtml,
  buildDoctorReportText,
  computeDoctorReportStats,
  type DoctorReportInput,
  type DoctorReportSections,
} from '@/utils/doctorReport';
import { formatGlucose, resolveGlucoseTargets } from '@/utils/glucose';
import { formatDate } from '@/utils/date';
import { formatWeight } from '@/utils/weight';
import { type Theme } from '@/theme/theme';

const RANGE_OPTIONS: Array<7 | 14 | 30> = [7, 14, 30];
const MAX_RANGE_DAYS = 30;

export default function DoctorReportScreen() {
  const theme = useTheme<Theme>();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const {
    gestationalLabel,
    dueDate,
    datingSource,
    isObLocked,
    babyCount,
    babyLabels,
  } = usePregnancyWeek();
  const weightUnit = useTrackingStore((s) => s.weightUnit);
  const userId = user?.id;
  // Read from the server, not the device: a doctor must never be told "nothing logged" because a phone is new.
  const { data: logs, isFetching, refetch } = useQuery({
    queryKey: ['doctor-report', userId],
    queryFn: () => trackingService.fetchLogs(userId!, { from: subDays(new Date(), MAX_RANGE_DAYS + 1).toISOString() }),
    enabled: Boolean(userId),
    staleTime: 0,
    gcTime: 0,
  });

  const [rangeDays, setRangeDays] = useState<7 | 14 | 30>(14);
  const [sections, setSections] = useState<DoctorReportSections>({
    glucose: true,
    bloodPressure: true,
    weight: true,
    kicks: true,
    symptoms: true,
  });
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const glucoseUnit = user?.glucose_unit ?? 'mg/dL';
  const glucoseTargets = useMemo(() => resolveGlucoseTargets(user?.glucose_targets), [user?.glucose_targets]);

  const datingLabel =
    datingSource === 'doctor_edd'
      ? isObLocked
        ? 'OB-Locked Doctor EDD'
        : 'Doctor EDD'
      : datingSource === 'ultrasound'
        ? isObLocked
          ? 'OB-Locked Ultrasound'
          : 'Ultrasound'
        : 'Last Period (LMP)';

  const reportInput: DoctorReportInput = useMemo(
    () => ({
      generatedAt: new Date(),
      rangeDays,
      patientName: user?.first_name?.trim() || 'Patient',
      gestationalLabel,
      dueDateLabel: dueDate ? formatDate(dueDate, 'MMM d, yyyy') : 'Not set',
      datingLabel,
      babyCount,
      babyLabels,
      healthConditions: user?.health_conditions ?? [],
      medicalNotes: user?.medical_notes ?? null,
      glucoseUnit,
      glucoseTargets,
      weightUnit,
      sections,
      glucoseLogs: logs?.glucose ?? [],
      mealLogs: logs?.meals ?? [],
      bloodPressureLogs: logs?.bloodPressure ?? [],
      weightLogs: logs?.weight ?? [],
      kickLogs: logs?.kicks ?? [],
      symptomLogs: logs?.symptoms ?? [],
    }),
    [
      rangeDays,
      user,
      gestationalLabel,
      dueDate,
      datingLabel,
      babyCount,
      babyLabels,
      glucoseUnit,
      glucoseTargets,
      weightUnit,
      sections,
      logs,
    ]
  );

  const stats = useMemo(() => computeDoctorReportStats(reportInput), [reportInput]);

  const toggleSection = (key: keyof DoctorReportSections) => {
    setSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleExportPdf = async () => {
    try {
      setIsExportingPdf(true);
      const html = buildDoctorReportHtml(reportInput);
      const { uri } = await Print.printToFileAsync({ html });
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, {
          mimeType: 'application/pdf',
          dialogTitle: 'Share Appointment Summary PDF',
          UTI: 'com.adobe.pdf',
        });
      } else {
        Alert.alert('PDF Ready', `Saved to ${uri}`);
      }
    } catch (err: any) {
      Alert.alert('PDF Export Failed', err?.message ?? 'Could not create the PDF report right now.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleShareText = async () => {
    try {
      await Share.share({
        title: `NurtureAI Report (${rangeDays}d)`,
        message: buildDoctorReportText(reportInput),
      });
    } catch (err: any) {
      Alert.alert('Share Failed', err?.message ?? 'Could not share summary.');
    }
  };

  const handleShareCsv = async () => {
    try {
      await Share.share({
        title: `NurtureAI Logs CSV (${rangeDays}d)`,
        message: buildDoctorReportCsv(reportInput),
      });
    } catch (err: any) {
      Alert.alert('Share Failed', err?.message ?? 'Could not share CSV.');
    }
  };

  return (
    <Screen scrollable={false} padded={false} safeTop={false} hasTabBar={false} backgroundColor="mainBackground">
      <ModalHeader
        title="Doctor Report"
        subtitle="Printable PDF, text summary & CSV"
        icon={FilePdfIcon}
        iconColor={theme.colors.primary}
        iconBackgroundColor="primaryLight"
        onClose={() => router.back()}
        closeLabel="Close doctor report"
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: Math.max(insets.bottom + 24, 32) }}
      >
        <Card variant="elevated" padding="m" style={{ borderRadius: 20 }}>
          <Text variant="label" color="textSecondary" marginBottom="s">
            TIME RANGE
          </Text>
          <Box flexDirection="row" gap="s">
            {RANGE_OPTIONS.map((days) => {
              const selected = rangeDays === days;
              return (
                <Touchable key={days} style={{ flex: 1 }} flex={1} onPress={() => setRangeDays(days)}>
                  <Box
                    alignItems="center"
                    paddingVertical="s"
                    borderRadius="full"
                    borderWidth={1}
                    backgroundColor={selected ? 'primary' : 'warmSurfaceSoft'}
                    borderColor={selected ? 'primary' : 'border'}
                  >
                    <Text variant="caption" weight="bold" color={selected ? 'textInverse' : 'textPrimary'}>
                      Last {days} days
                    </Text>
                  </Box>
                </Touchable>
              );
            })}
          </Box>
        </Card>

        <Card variant="elevated" padding="m" style={{ borderRadius: 20 }}>
          <Text variant="label" color="textSecondary" marginBottom="s">
            INCLUDE SECTIONS
          </Text>
          <Box flexDirection="row" flexWrap="wrap" gap="s">
            {([
              { key: 'glucose', label: 'Glucose' },
              { key: 'bloodPressure', label: 'Blood Pressure' },
              { key: 'weight', label: 'Weight' },
              { key: 'kicks', label: 'Kicks (Per Baby)' },
              { key: 'symptoms', label: 'Symptoms' },
            ] as const).map((item) => {
              const selected = sections[item.key];
              return (
                <Touchable key={item.key} onPress={() => toggleSection(item.key)}>
                  <Box
                    flexDirection="row"
                    alignItems="center"
                    gap="xs"
                    paddingHorizontal="m"
                    paddingVertical="s"
                    borderRadius="full"
                    borderWidth={1}
                    backgroundColor={selected ? 'primaryLight' : 'warmSurfaceSoft'}
                    borderColor={selected ? 'primary' : 'border'}
                  >
                    {selected && <CheckIcon size={13} color={theme.colors.primary} weight="bold" />}
                    <Text variant="caption" weight={selected ? 'bold' : 'regular'} color={selected ? 'primaryDark' : 'textSecondary'}>
                      {item.label}
                    </Text>
                  </Box>
                </Touchable>
              );
            })}
          </Box>
        </Card>

        {!logs && (
          <Card variant="elevated" padding="m" style={{ borderRadius: 20 }}>
            <Text variant="bodySmall" color="textSecondary" marginBottom={isFetching ? undefined : 'm'}>
              {isFetching
                ? 'Loading your logs…'
                : 'Your logs could not be loaded, so no report can be made yet. Check your connection and try again.'}
            </Text>
            {!isFetching && <Button title="Try Again" onPress={() => refetch()} variant="outline" size="sm" />}
          </Card>
        )}

        {/* Live Preview Summary */}
        {logs && (
        <Card variant="elevated" padding="m" style={{ borderRadius: 20 }}>
          <Box flexDirection="row" alignItems="center" gap="xs" marginBottom="s">
            <FileTextIcon size={18} color={theme.colors.primary} weight="fill" />
            <Text variant="h3">Summary Preview</Text>
          </Box>

          <Box gap="s">
            {sections.glucose && (
              <Box backgroundColor="warmSurfaceSoft" borderRadius="m" padding="m">
                <Text variant="caption" weight="bold" color="textPrimary">
                  Glucose ({stats.glucoseCount} readings)
                </Text>
                <Text variant="caption" color="textSecondary" marginTop="xs">
                  Fasting avg: {stats.avgFastingMgdl !== null ? formatGlucose(stats.avgFastingMgdl, glucoseUnit) : '—'} · 1h avg: {stats.avgPost1hMgdl !== null ? formatGlucose(stats.avgPost1hMgdl, glucoseUnit) : '—'} · Above ref: {stats.glucoseAboveRefCount}
                </Text>
              </Box>
            )}

            {sections.bloodPressure && (
              <Box backgroundColor="warmSurfaceSoft" borderRadius="m" padding="m">
                <Text variant="caption" weight="bold" color="textPrimary">
                  Blood Pressure ({stats.bpCount} readings)
                </Text>
                <Text variant="caption" color="textSecondary" marginTop="xs">
                  Peak: {stats.peakBp ? `${stats.peakBp.systolic}/${stats.peakBp.diastolic} mmHg` : '—'} · Flagged: {stats.bpFlaggedCount}
                </Text>
              </Box>
            )}

            {sections.weight && (
              <Box backgroundColor="warmSurfaceSoft" borderRadius="m" padding="m">
                <Text variant="caption" weight="bold" color="textPrimary">Weight</Text>
                <Text variant="caption" color="textSecondary" marginTop="xs">
                  Period change: {stats.weightDeltaKg !== null ? `${stats.weightDeltaKg >= 0 ? '+' : ''}${formatWeight(stats.weightDeltaKg, weightUnit)}` : '—'}
                </Text>
              </Box>
            )}

            {sections.kicks && (
              <Box backgroundColor="warmSurfaceSoft" borderRadius="m" padding="m">
                <Text variant="caption" weight="bold" color="textPrimary">Fetal Movement</Text>
                <Text variant="caption" color="textSecondary" marginTop="xs">
                  {Object.keys(stats.kickCountByBaby).length
                    ? Object.entries(stats.kickCountByBaby)
                        .map(([label, info]) => `${label}: ${info.sessions} sessions (${info.totalKicks} kicks)`)
                        .join(' · ')
                    : 'No kick sessions in this period.'}
                </Text>
              </Box>
            )}
          </Box>
        </Card>
        )}

        <Box gap="s">
          <Button
            title="Export Printable PDF"
            onPress={handleExportPdf}
            loading={isExportingPdf}
            disabled={!logs}
            variant="primary"
            size="lg"
          />
          <Button title="Share Text Summary" onPress={handleShareText} disabled={!logs} variant="outline" size="sm" />
          <Button title="Share CSV Data" onPress={handleShareCsv} disabled={!logs} variant="ghost" size="sm" />
        </Box>

        <Text variant="micro" color="textMuted" textAlign="center">
          Self-logged informational summary only. NurtureAI is not a cleared medical device. Always verify readings with your healthcare provider.
        </Text>
      </ScrollView>
    </Screen>
  );
}
