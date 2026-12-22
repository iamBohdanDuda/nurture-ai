import React, { useState } from 'react';
import { useTheme } from '@shopify/restyle';
import {
  CaretDownIcon,
  CaretUpIcon,
  CheckCircleIcon,
  ClockIcon,
  HandHeartIcon,
  WarningCircleIcon,
} from 'phosphor-react-native';
import { Box, Card, Text } from '@/theme/restyleComponents';
import { Touchable } from '@/components/primitives/Touchable';
import { LABOR_SIGNS_GUIDE } from '@/utils/pregnancy';
import { type PregnancyPhase } from '@/utils/date';
import { type Theme } from '@/theme/theme';

interface WaitingModeCardProps {
  gestationalLabel: string;
  daysPastDue: number;
  phase: PregnancyPhase;
  stillWaitingConfirmedAt: string | null;
  onConfirmStillWaiting: () => void | Promise<void>;
  isSaving?: boolean;
}

export function WaitingModeCard({
  gestationalLabel,
  daysPastDue,
  phase,
  stillWaitingConfirmedAt,
  onConfirmStillWaiting,
  isSaving = false,
}: WaitingModeCardProps) {
  const theme = useTheme<Theme>();
  const [showSigns, setShowSigns] = useState(false);

  const isExtended = phase === 'extended';
  const confirmed = Boolean(stillWaitingConfirmedAt);

  return (
    <Card
      variant="elevated"
      marginBottom="l"
      padding="m"
      style={{
        borderRadius: 24,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: isExtended ? theme.colors.coral : theme.colors.accent,
      }}
    >
      {/* Header Row */}
      <Box flexDirection="row" alignItems="center" justifyContent="space-between" marginBottom="s">
        <Box
          flexDirection="row"
          alignItems="center"
          gap="xs"
          backgroundColor={isExtended ? 'peachSubtle' : 'accentLight'}
          paddingHorizontal="s"
          paddingVertical="xs"
          borderRadius="full"
        >
          <ClockIcon
            size={14}
            color={isExtended ? theme.colors.coral : theme.colors.accent}
            weight="fill"
          />
          <Text
            variant="overline"
            weight="bold"
            color={isExtended ? 'coral' : 'accent'}
          >
            {isExtended
              ? `WEEK ${gestationalLabel} · CHECK IN`
              : `WEEK ${gestationalLabel} · STILL WAITING`}
          </Text>
        </Box>

        <Text variant="caption" weight="semibold" color="textSecondary">
          +{daysPastDue} {daysPastDue === 1 ? 'day' : 'days'}
        </Text>
      </Box>

      {/* Calm Title & Reassurance */}
      <Text variant="h3" color="textPrimary" marginBottom="xs">
        {isExtended
          ? 'Past 42 weeks — gentle provider check-in'
          : 'Waiting calmly for baby'}
      </Text>
      <Text variant="bodySmall" color="textSecondary" marginBottom="m">
        {isExtended
          ? 'Your logs and timeline stay active with no reset. If you have not already spoken with your provider or midwife about monitoring options, check in today.'
          : 'It is completely normal to pass your estimated due date. Your timeline and daily logs continue gently until baby arrives—no sudden resets or assumptions.'}
      </Text>

      {/* Explicit "Not born yet" confirmation control */}
      {confirmed ? (
        <Box
          flexDirection="row"
          alignItems="center"
          gap="s"
          backgroundColor="secondaryLight"
          borderRadius="l"
          padding="m"
          marginBottom="s"
        >
          <CheckCircleIcon size={20} color={theme.colors.secondary} weight="fill" />
          <Text variant="caption" color="textPrimary" weight="semibold" style={{ flex: 1 }}>
            Noted — we are right here waiting with you. Your timeline and tracking logs stay active.
          </Text>
        </Box>
      ) : (
        <Touchable
          onPress={onConfirmStillWaiting}
          disabled={isSaving}
          activeScale={0.97}
          accessibilityRole="button"
          accessibilityLabel="No, baby hasn't arrived yet"
          style={{ marginBottom: 12 }}
        >
          <Box
            flexDirection="row"
            alignItems="center"
            justifyContent="center"
            gap="xs"
            backgroundColor="accentLight"
            borderWidth={1}
            borderColor="accent"
            borderRadius="l"
            paddingVertical="s"
            paddingHorizontal="m"
            opacity={isSaving ? 0.6 : 1}
          >
            <HandHeartIcon size={18} color={theme.colors.accent} weight="fill" />
            <Text variant="buttonSmall" color="accent">
              {isSaving ? 'Saving...' : "No, baby hasn't arrived yet"}
            </Text>
          </Box>
        </Touchable>
      )}

      {/* Expandable Signs of Labor Checklist */}
      <Touchable
        onPress={() => setShowSigns((prev) => !prev)}
        accessibilityRole="button"
        accessibilityLabel="Signs of labor and when to call"
      >
        <Box
          flexDirection="row"
          alignItems="center"
          justifyContent="space-between"
          backgroundColor="warmSurfaceSoft"
          borderRadius="l"
          paddingHorizontal="m"
          paddingVertical="s"
          borderWidth={1}
          borderColor="border"
        >
          <Text variant="bodySmall" weight="semibold" color="textPrimary">
            Signs of labor & when to call
          </Text>
          {showSigns ? (
            <CaretUpIcon size={16} color={theme.colors.textSecondary} weight="bold" />
          ) : (
            <CaretDownIcon size={16} color={theme.colors.textSecondary} weight="bold" />
          )}
        </Box>
      </Touchable>

      {showSigns && (
        <Box marginTop="s" gap="s">
          {LABOR_SIGNS_GUIDE.map((item) => (
            <Box
              key={item.id}
              backgroundColor={item.urgent ? 'peachSubtle' : 'mainBackground'}
              borderRadius="m"
              padding="m"
              borderWidth={1}
              borderColor={item.urgent ? 'coral' : 'border'}
            >
              <Box flexDirection="row" alignItems="center" gap="xs" marginBottom="xs">
                {item.urgent && (
                  <WarningCircleIcon size={16} color={theme.colors.coral} weight="fill" />
                )}
                <Text
                  variant="bodySmall"
                  weight="semibold"
                  color={item.urgent ? 'coral' : 'textPrimary'}
                >
                  {item.title}
                </Text>
              </Box>
              <Text variant="caption" color="textSecondary">
                {item.detail}
              </Text>
            </Box>
          ))}
        </Box>
      )}
    </Card>
  );
}
