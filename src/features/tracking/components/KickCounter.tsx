import React, { useState, useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import { useTheme } from '@shopify/restyle';
import { LinearGradient } from 'expo-linear-gradient';
import { CheckCircleIcon, ClockIcon, FootprintsIcon, SparkleIcon } from 'phosphor-react-native';
import { Card, Box, Text } from '@/theme/restyleComponents';
import { Button } from '@/components/ui/Button';
import { Touchable } from '@/components/primitives/Touchable';
import { useTrackingStore } from '@/stores/trackingStore';
import { trackingService } from '../services/trackingService';
import { useAuthStore } from '@/stores/authStore';
import { usePregnancyWeek } from '@/hooks/usePregnancyWeek';
import { type Theme, GRADIENTS } from '@/theme/theme';
import { formatLogTimestamp } from '@/utils/date';

export function KickCounter() {
  const theme = useTheme<Theme>();
  const user = useAuthStore((s) => s.user);
  const { currentWeek } = usePregnancyWeek();
  const { kickLogs, addKickLog } = useTrackingStore();

  const [kickCount, setKickCount] = useState(0);
  const [isActive, setIsActive] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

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

  const handleTapKick = () => {
    if (!isActive) {
      setIsActive(true);
    }
    setKickCount((c) => c + 1);
  };

  const handleFinishSession = async () => {
    if (kickCount === 0) return;
    setIsActive(false);
    if (timerRef.current) clearInterval(timerRef.current);

    if (user?.id) {
      try {
        const log = await trackingService.logKickSession(
          user.id,
          kickCount,
          seconds,
          currentWeek
        );
        addKickLog(log);
      } catch (err) {
        // Keep the count on screen so Finish can be tapped again
        console.warn('Failed to save kick session', err);
        Alert.alert('Not saved', 'Could not save this kick session. Check your connection and try again.');
        return;
      }
    }

    setKickCount(0);
    setSeconds(0);
  };

  const handleResetSession = () => {
    setIsActive(false);
    if (timerRef.current) clearInterval(timerRef.current);
    setKickCount(0);
    setSeconds(0);
  };

  const formatTimer = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const isGoalReached = kickCount >= 10;

  return (
    <Card
      variant="elevated"
      marginBottom="m"
      style={{ borderRadius: 20, overflow: 'hidden' }}
    >
      {/* Subtle background gradient */}
      <LinearGradient
        colors={[
          theme.colors.surfaceElevated,
          isGoalReached ? theme.colors.secondaryLight : theme.colors.peachSubtle,
        ]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 20 }}
      />

      <Box flexDirection="row" alignItems="center" justifyContent="space-between" marginBottom="s">
        <Box flexDirection="row" alignItems="center">
          <FootprintsIcon size={24} color={theme.colors.primary} weight="fill" style={{ marginRight: 8 }} />
          <Text variant="h3">Kick Counter</Text>
        </Box>
        <Box
          backgroundColor={isGoalReached ? 'secondaryLight' : 'coralLight'}
          paddingHorizontal="m"
          paddingVertical="xs"
          borderRadius="full"
        >
          <Text
            variant="statLabel"
            color={isGoalReached ? 'secondary' : 'coral'}
            style={{ textTransform: 'uppercase' }}
          >
            TARGET: 10–12
          </Text>
        </Box>
      </Box>

      <Box flexDirection="row" alignItems="flex-start" gap="xs" marginBottom="m">
        <CheckCircleIcon
          size={16}
          color={theme.colors.secondary}
          weight="fill"
          style={{ marginTop: 2 }}
        />
        <Text
          variant="bodySmall"
          color="textSecondary"
          style={{ flex: 1 }}
        >
          General reference: 10–12 movements in 2 hours. Normal patterns vary—contact your care provider right away if you notice any decrease in movement, regardless of count.
        </Text>
      </Box>

      {/* Large Pulsing Kick Button */}
      <Box alignItems="center" my="m">
        <Touchable onPress={handleTapKick} activeScale={0.88}>
          <Box
            width={130}
            height={130}
            borderRadius="full"
            alignItems="center"
            justifyContent="center"
            style={{ overflow: 'hidden' }}
          >
            <LinearGradient
              colors={
                isGoalReached
                  ? (['#48BB78', '#68D391'])
                  : (GRADIENTS.primary)
              }
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                width: 130,
                height: 130,
                borderRadius: 65,
                alignItems: 'center',
                justifyContent: 'center',
                shadowColor: isGoalReached
                  ? theme.colors.secondary
                  : theme.colors.primary,
                shadowOpacity: 0.3,
                shadowOffset: { width: 0, height: 6 },
                shadowRadius: 16,
                elevation: 8,
              }}
            >
              <Text variant="displayLarge" color="textInverse" style={{ fontSize: 42 }}>
                {kickCount}
              </Text>
              <Text variant="statLabel" color="textInverse" style={{ opacity: 0.85 }}>
                TAP TO COUNT
              </Text>
            </LinearGradient>
          </Box>
        </Touchable>
      </Box>

      {/* Live Session Timer & Controls */}
      {kickCount > 0 && (
        <Box alignItems="center" marginTop="s">
          <Box
            backgroundColor="peachSubtle"
            borderRadius="full"
            paddingHorizontal="l"
            paddingVertical="s"
            marginBottom="m"
          >
            <Box flexDirection="row" alignItems="center" gap="xs">
              <ClockIcon size={16} color={theme.colors.textPrimary} weight="bold" />
              <Text variant="body" fontFamily="Inter_600SemiBold" color="textPrimary">
                {formatTimer(seconds)}
              </Text>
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
            {kickLogs.slice(0, 3).map((log) => (
              <Box
                key={log.id}
                flexDirection="row"
                justifyContent="space-between"
                alignItems="center"
                backgroundColor="peachSubtle"
                borderRadius="m"
                paddingHorizontal="m"
                paddingVertical="s"
              >
                <Box flexDirection="row" alignItems="center">
                  <SparkleIcon size={16} color={theme.colors.primary} weight="fill" />
                  <Text variant="bodySmall" marginLeft="xs" fontFamily="Inter_600SemiBold">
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
