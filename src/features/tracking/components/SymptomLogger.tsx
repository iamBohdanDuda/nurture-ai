import React, { useState } from 'react';
import { Alert } from 'react-native';
import { useTheme } from '@shopify/restyle';
import { LinearGradient } from 'expo-linear-gradient';
import {
  BatteryLowIcon,
  BrainIcon,
  CookieIcon,
  FireIcon,
  HandIcon,
  LightningIcon,
  MoonIcon,
  PersonSimpleIcon,
  SmileyNervousIcon,
  SmileyIcon,
} from 'phosphor-react-native';
import { Card, Box, Text } from '@/theme/restyleComponents';
import { Touchable } from '@/components/primitives/Touchable';
import { Button } from '@/components/ui/Button';
import { FeatureIcon } from '@/components/ui/FeatureIcon';
import { useTrackingStore } from '@/stores/trackingStore';
import { trackingService } from '../services/trackingService';
import { useAuthStore } from '@/stores/authStore';
import { usePregnancyWeek } from '@/hooks/usePregnancyWeek';
import { SEVERITY_COLORS, type Theme } from '@/theme/theme';
import { FEATURES } from '@/theme/features';
import { formatLogTimestamp } from '@/utils/date';

const COMMON_SYMPTOMS = [
  { name: 'Nausea', icon: SmileyNervousIcon },
  { name: 'Fatigue', icon: BatteryLowIcon },
  { name: 'Backache', icon: PersonSimpleIcon },
  { name: 'Heartburn', icon: FireIcon },
  { name: 'Headache', icon: BrainIcon },
  { name: 'Cramps', icon: LightningIcon },
  { name: 'Swelling', icon: HandIcon },
  { name: 'Cravings', icon: CookieIcon },
  { name: 'Mood Swings', icon: SmileyIcon },
  { name: 'Insomnia', icon: MoonIcon },
];

const SEVERITY_LEVELS = [
  { level: 1, label: 'Mild' },
  { level: 2, label: 'Moderate' },
  { level: 3, label: 'Medium' },
  { level: 4, label: 'High' },
  { level: 5, label: 'Severe' },
];

export function SymptomLogger() {
  const theme = useTheme<Theme>();
  const user = useAuthStore((s) => s.user);
  const { currentWeek } = usePregnancyWeek();
  const { symptomLogs, addSymptomLog } = useTrackingStore();

  const [activeSymptom, setActiveSymptom] = useState<string | null>(null);
  const [selectedSeverity, setSelectedSeverity] = useState<number>(2);

  const handleSaveSymptom = async () => {
    if (!activeSymptom) return;
    const symptomNameClean = activeSymptom;

    if (user?.id) {
      try {
        const log = await trackingService.logSymptom(
          user.id,
          symptomNameClean,
          selectedSeverity,
          currentWeek
        );
        addSymptomLog(log);
      } catch (err) {
        console.warn('Failed to save symptom log', err);
        Alert.alert('Not saved', 'Could not save this symptom. Check your connection and try again.');
        return;
      }
    }
    setActiveSymptom(null);
  };

  return (
    <Card
      variant="elevated"
      marginBottom="m"
      style={{ borderRadius: 20, overflow: 'hidden' }}
    >
      <LinearGradient
        colors={[theme.colors.surfaceElevated, theme.colors[FEATURES.symptoms.soft]]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 20 }}
      />

      <Box flexDirection="row" alignItems="center" marginBottom="s">
        <FeatureIcon feature="symptoms" />
        <Text variant="h3" marginLeft="s">Log Symptoms</Text>
      </Box>
      <Text variant="bodySmall" color="textSecondary" marginBottom="m">
        Select a symptom and log its severity to build your AI health timeline.
      </Text>

      <Box flexDirection="row" flexWrap="wrap" gap="s" marginBottom="m">
        {COMMON_SYMPTOMS.map((symp) => {
          const isSelected = activeSymptom === symp.name;
          return (
            <Touchable key={symp.name} onPress={() => setActiveSymptom(symp.name)}>
              <Box
                flexDirection="row"
                alignItems="center"
                gap="xs"
                paddingVertical="s"
                paddingHorizontal="m"
                borderRadius="full"
                borderWidth={1}
                backgroundColor={isSelected ? FEATURES.symptoms.color : 'surfaceElevated'}
                borderColor={isSelected ? FEATURES.symptoms.color : 'border'}
              >
                <symp.icon
                  size={16}
                  color={isSelected ? theme.colors.textInverse : theme.colors.textPrimary}
                  weight="regular"
                />
                <Text
                  variant="label"
                  color={isSelected ? 'textInverse' : 'textPrimary'}
                >
                  {symp.name}
                </Text>
              </Box>
            </Touchable>
          );
        })}
      </Box>

      {/* Severity Selector */}
      {activeSymptom && (
        <Box
          backgroundColor="primaryBackground"
          borderRadius="l"
          padding="m"
          borderWidth={1}
          borderColor="border"
          marginBottom="m"
          style={{ borderRadius: 16 }}
        >
          <Text variant="bodySmall" weight="semibold" marginBottom="s">
            Severity for {activeSymptom}:
          </Text>

          <Box flexDirection="row" justifyContent="space-between" marginBottom="m">
            {SEVERITY_LEVELS.map((item) => {
              const isChosen = selectedSeverity === item.level;
              return (
                <Touchable key={item.level} onPress={() => setSelectedSeverity(item.level)}>
                  <Box
                    alignItems="center"
                    paddingVertical="xs"
                    paddingHorizontal="s"
                    borderRadius="m"
                    backgroundColor={isChosen ? 'warmSurfaceSoft' : 'transparent'}
                  >
                    <Box
                      width={isChosen ? 28 : 20}
                      height={isChosen ? 28 : 20}
                      borderRadius="full"
                      style={{ backgroundColor: SEVERITY_COLORS[item.level - 1] }}
                    />
                    <Text
                      variant="caption"
                      weight={isChosen ? 'bold' : 'regular'}
                      color="textSecondary"
                      marginTop="xs"
                    >
                      {item.level}
                    </Text>
                  </Box>
                </Touchable>
              );
            })}
          </Box>

          <Button
            title={`Log ${activeSymptom} (${selectedSeverity}/5)`}
            onPress={handleSaveSymptom}
            size="sm"
          />
        </Box>
      )}

      {/* Recent Symptom Logs */}
      {symptomLogs.length > 0 && (
        <Box paddingTop="m" borderTopWidth={1} borderColor="border">
          <Text variant="label" marginBottom="s" color="textSecondary">
            Recent Logged Symptoms
          </Text>
          <Box gap="xs">
            {symptomLogs.slice(0, 4).map((log) => (
              <Box
                key={log.id}
                flexDirection="row"
                justifyContent="space-between"
                alignItems="center"
                backgroundColor="warmSurfaceSoft"
                borderRadius="m"
                paddingHorizontal="m"
                paddingVertical="s"
              >
                <Box flexDirection="row" alignItems="center">
                  <Text variant="bodySmall" weight="semibold">
                    {log.symptom_name}
                  </Text>
                  <Box flexDirection="row" alignItems="center" gap="xs" marginLeft="s">
                    <Box
                      width={10}
                      height={10}
                      borderRadius="full"
                      style={{ backgroundColor: SEVERITY_COLORS[Math.min(log.severity, 5) - 1] }}
                    />
                    <Text variant="caption" weight="bold" color="textSecondary">
                      Sev {log.severity}/5
                    </Text>
                  </Box>
                </Box>
                <Text variant="caption" color="textMuted">
                  {formatLogTimestamp(log.logged_at)}
                </Text>
              </Box>
            ))}
          </Box>
        </Box>
      )}
    </Card>
  );
}
