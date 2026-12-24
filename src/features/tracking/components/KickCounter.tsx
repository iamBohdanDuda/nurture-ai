import React, { useState, useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import { useTheme } from '@shopify/restyle';
import { LinearGradient } from 'expo-linear-gradient';
import { CheckCircleIcon, ClockIcon, SparkleIcon } from 'phosphor-react-native';
import { Card, Box, Text } from '@/theme/restyleComponents';
import { Button } from '@/components/ui/Button';
import { FeatureIcon } from '@/components/ui/FeatureIcon';
import { Touchable } from '@/components/primitives/Touchable';
import { useTrackingStore } from '@/stores/trackingStore';
import { trackingService } from '../services/trackingService';
import { useAuthStore } from '@/stores/authStore';
import { usePregnancyWeek } from '@/hooks/usePregnancyWeek';
import { type Theme, GRADIENTS } from '@/theme/theme';
import { FEATURES } from '@/theme/features';
import { formatLogTimestamp } from '@/utils/date';

function createSessionId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function KickCounter() {
  const theme = useTheme<Theme>();
  const user = useAuthStore((s) => s.user);
  const { currentWeek, babyLabels, isMultiple } = usePregnancyWeek();
  const { kickLogs, addKickLog } = useTrackingStore();

  const [counts, setCounts] = useState<Record<string, number>>({});
  const [selectedBaby, setSelectedBaby] = useState<string>(babyLabels[0] ?? 'Baby');
  const [isActive, setIsActive] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!babyLabels.includes(selectedBaby)) {
      setSelectedBaby(babyLabels[0] ?? 'Baby');
    }
  }, [babyLabels, selectedBaby]);

  useEffect(() => {
    if (isActive) {
      timerRef.current = setInterval(() => {
        setSeconds((s) => s + 1);
      }, 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isActive]);

  const activeBaby = isMultiple ? selectedBaby : babyLabels[0] ?? 'Baby';
  const activeCount = counts[activeBaby] ?? 0;
  const totalCount = babyLabels.reduce((sum, label) => sum + (counts[label] ?? 0), 0);

  const handleTapKick = (babyLabel: string) => {
    if (!isActive) {
      setIsActive(true);
    }
    setCounts((prev) => ({
      ...prev,
      [babyLabel]: (prev[babyLabel] ?? 0) + 1,
    }));
  };

  const handleFinishSession = async () => {
    if (totalCount === 0 || isSaving) return;
    setIsActive(false);
    if (timerRef.current) clearInterval(timerRef.current);

    if (user?.id) {
      setIsSaving(true);
      try {
        const sessionId = isMultiple ? createSessionId() : null;
        const entries = babyLabels.filter((label) => (counts[label] ?? 0) > 0);
        for (const label of entries) {
          const log = await trackingService.logKickSession(
            user.id,
            counts[label] ?? 0,
            seconds,
            currentWeek,
            undefined,
            { babyLabel: label, sessionId }
          );
          addKickLog(log);
        }
      } catch (err) {
        // Keep counts on screen so Save Session can be tapped again
        console.warn('Failed to save kick session', err);
        Alert.alert('Not saved', 'Could not save this kick session. Check your connection and try again.');
        setIsSaving(false);
        return;
      } finally {
        setIsSaving(false);
      }
    }

    setCounts({});
    setSeconds(0);
  };

  const handleResetSession = () => {
    setIsActive(false);
    if (timerRef.current) clearInterval(timerRef.current);
    setCounts({});
    setSeconds(0);
  };

  const formatTimer = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const isGoalReached = activeCount >= 10;

  return (
    <Card
      variant="elevated"
      marginBottom="m"
      style={{ borderRadius: 20, overflow: 'hidden' }}
    >
      <LinearGradient
        colors={[
          theme.colors.surfaceElevated,
          isGoalReached ? theme.colors.successSoft : theme.colors[FEATURES.kicks.soft],
        ]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 20 }}
      />

      <Box flexDirection="row" alignItems="center" justifyContent="space-between" marginBottom="s">
        <Box flexDirection="row" alignItems="center">
          <FeatureIcon feature="kicks" />
          <Text variant="h3" marginLeft="s">{isMultiple ? 'Kick Counter (Per Baby)' : 'Kick Counter'}</Text>
        </Box>
        <Box
          backgroundColor={isGoalReached ? 'successSoft' : FEATURES.kicks.soft}
          paddingHorizontal="m"
          paddingVertical="xs"
          borderRadius="full"
        >
          <Text
            variant="overline"
            color={isGoalReached ? 'success' : 'primaryDark'}
          >
            {isMultiple ? `${activeBaby}: ${activeCount}/10` : 'TARGET: 10–12'}
          </Text>
        </Box>
      </Box>

      <Box flexDirection="row" alignItems="flex-start" gap="xs" marginBottom="m">
        <CheckCircleIcon
          size={16}
          color={theme.colors.success}
          weight="fill"
          style={{ marginTop: 2 }}
        />
        <Text variant="bodySmall" color="textSecondary" style={{ flex: 1 }}>
          {isMultiple
            ? 'Track movements separately for each baby using the tabs below. Contact your care provider right away if you notice a decrease in movement for any baby, regardless of count.'
            : 'General reference: 10–12 movements in 2 hours. Normal patterns vary—contact your care provider right away if you notice any decrease in movement, regardless of count.'}
        </Text>
      </Box>

      {/* Per-baby selector for Twins / Triplets */}
      {isMultiple && (
        <Box flexDirection="row" gap="s" marginBottom="m">
          {babyLabels.map((label) => {
            const count = counts[label] ?? 0;
            const selected = activeBaby === label;
            const done = count >= 10;
            return (
              <Touchable
                key={label}
                style={{ flex: 1 }}
                flex={1}
                onPress={() => setSelectedBaby(label)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`Select ${label}, ${count} kicks`}
              >
                <Box
                  alignItems="center"
                  paddingVertical="s"
                  paddingHorizontal="xs"
                  borderRadius="l"
                  borderWidth={selected ? 2 : 1}
                  backgroundColor={done ? 'successSoft' : selected ? FEATURES.kicks.soft : 'surfaceElevated'}
                  borderColor={done ? 'success' : selected ? FEATURES.kicks.color : 'border'}
                >
                  <Text
                    variant="caption"
                    weight="bold"
                    color={done ? 'success' : selected ? 'primaryDark' : 'textPrimary'}
                    numberOfLines={1}
                  >
                    {label}
                  </Text>
                  <Text variant="h3" color={done ? 'success' : 'textPrimary'}>
                    {count}
                  </Text>
                </Box>
              </Touchable>
            );
          })}
        </Box>
      )}

      {/* Large Kick Button */}
      <Box alignItems="center" my="m">
        <Touchable
          onPress={() => handleTapKick(activeBaby)}
          activeScale={0.88}
          accessibilityRole="button"
          accessibilityLabel={`Record kick for ${activeBaby}`}
        >
          <Box
            width={130}
            height={130}
            borderRadius="full"
            alignItems="center"
            justifyContent="center"
            style={{ overflow: 'hidden' }}
          >
            <LinearGradient
              colors={isGoalReached ? [theme.colors.success, theme.colors.success] : GRADIENTS.primary}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                width: 130,
                height: 130,
                borderRadius: 65,
                alignItems: 'center',
                justifyContent: 'center',
                shadowColor: isGoalReached ? theme.colors.success : theme.colors.primary,
                shadowOpacity: 0.3,
                shadowOffset: { width: 0, height: 6 },
                shadowRadius: 16,
                elevation: 8,
              }}
            >
              <Text variant="display" color="textInverse">
                {activeCount}
              </Text>
              <Text variant="overline" color="textInverse" style={{ opacity: 0.85 }}>
                {isMultiple ? activeBaby.toUpperCase() : 'TAP TO COUNT'}
              </Text>
            </LinearGradient>
          </Box>
        </Touchable>
      </Box>

      {/* Live Session Timer & Controls */}
      {totalCount > 0 && (
        <Box alignItems="center" marginTop="s">
          <Box
            backgroundColor="warmSurfaceSoft"
            borderRadius="full"
            paddingHorizontal="l"
            paddingVertical="s"
            marginBottom="m"
          >
            <Box flexDirection="row" alignItems="center" gap="xs">
              <ClockIcon size={16} color={theme.colors.textPrimary} weight="bold" />
              <Text variant="body" weight="semibold" color="textPrimary">
                {formatTimer(seconds)}
              </Text>
              {isMultiple && (
                <Text variant="caption" color="textSecondary">
                  · Total: {totalCount}
                </Text>
              )}
            </Box>
          </Box>

          <Box flexDirection="row" gap="s" width="100%">
            <Box flex={1}>
              <Button
                title="Reset"
                onPress={handleResetSession}
                variant="ghost"
                size="sm"
              />
            </Box>
            <Box flex={1}>
              <Button
                title="Save Session"
                onPress={handleFinishSession}
                loading={isSaving}
                variant="primary"
                size="sm"
              />
            </Box>
          </Box>
        </Box>
      )}

      {/* Recent Kick Sessions History */}
      {kickLogs.length > 0 && (
        <Box marginTop="m" paddingTop="m" borderTopWidth={1} borderColor="border">
          <Text variant="label" marginBottom="s" color="textSecondary">
            Recent Kick Log History
          </Text>
          <Box gap="xs">
            {kickLogs.slice(0, 6).map((log) => (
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
                <Box flexDirection="row" alignItems="center" flex={1} marginRight="s">
                  <SparkleIcon size={16} color={theme.colors.primary} weight="fill" />
                  <Text variant="bodySmall" marginLeft="xs" weight="semibold" numberOfLines={1}>
                    {log.baby_label && log.baby_label !== 'Baby' ? `${log.baby_label}: ` : ''}
                    {log.kick_count} Kicks in {Math.round(log.duration_seconds / 60)} mins
                  </Text>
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
