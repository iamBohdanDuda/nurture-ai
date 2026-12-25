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
import { type ExpectedDeliveryWindow, type PregnancyPhase } from '@/utils/date';
import { type Theme } from '@/theme/theme';

interface WaitingModeCardProps {
  gestationalLabel: string;
  daysPastDue: number;
  phase: PregnancyPhase;
  babyCount: 1 | 2 | 3;
  expectedDeliveryWindow: ExpectedDeliveryWindow;
  stillWaitingConfirmedAt: string | null;
  onConfirmStillWaiting: () => void | Promise<void>;
  isSaving?: boolean;
}

export function WaitingModeCard({
  gestationalLabel,
  daysPastDue,
  phase,
  babyCount,
  expectedDeliveryWindow,
  stillWaitingConfirmedAt,
  onConfirmStillWaiting,
  isSaving = false,
}: WaitingModeCardProps) {
  const theme = useTheme<Theme>();
  const [showSigns, setShowSigns] = useState(false);

  const isExtended = phase === 'extended';
  const confirmed = Boolean(stillWaitingConfirmedAt);
  const babies = babyCount === 3 ? 'triplets' : babyCount === 2 ? 'twins' : 'baby';
  const notYetLabel = babyCount > 1 ? "No, the babies haven't arrived yet" : "No, baby hasn't arrived yet";
  // Multiples are planned earlier, so passing their usual window is a reason to talk to the care team.
  const { title, body } =
    babyCount > 1
      ? {
          title: isExtended
            ? `Past ${babyCount === 3 ? 36 : 39} weeks with ${babies}: check in with your care team`
            : `Past the usual window for ${babies}`,
          body: `The general planning window for ${babies} is ${expectedDeliveryWindow.label}. ${
            isExtended
              ? 'If you have not already agreed a birth plan with your OB or MFM, contact them today.'
              : 'Your OB or MFM may have a different plan for you. Confirm with them when birth is planned.'
          } Your logs and timeline stay active.`,
        }
      : {
          title: isExtended ? 'Past 42 weeks — gentle provider check-in' : 'Waiting calmly for baby',
          body: isExtended
            ? 'Your logs and timeline stay active with no reset. If you have not already spoken with your provider or midwife about monitoring options, check in today.'
            : 'It is completely normal to pass your estimated due date. Your timeline and daily logs continue gently until baby arrives—no sudden resets or assumptions.',
        };

  return (
    <Card
      variant="elevated"
      marginBottom="l"
      padding="m"
      style={{
        borderRadius: 24,
        borderWidth: 1,
        borderColor: isExtended ? theme.colors.warning : theme.colors.primary,
      }}
    >
      {/* Header Row */}
      <Box flexDirection="row" alignItems="center" justifyContent="space-between" marginBottom="s">
        <Box
          flexDirection="row"
          alignItems="center"
          gap="xs"
          backgroundColor={isExtended ? 'warningSoft' : 'primaryLight'}
          paddingHorizontal="s"
          paddingVertical="xs"
          borderRadius="full"
        >
          <ClockIcon
            size={14}
            color={isExtended ? theme.colors.warning : theme.colors.primary}
            weight="fill"
          />
          <Text
            variant="overline"
            weight="bold"
            color={isExtended ? 'warning' : 'primaryDark'}
          >
            {isExtended
              ? `WEEK ${gestationalLabel} · CHECK IN`
              : `WEEK ${gestationalLabel} · STILL WAITING`}
          </Text>
        </Box>

        {daysPastDue > 0 && (
          <Text variant="caption" weight="semibold" color="textSecondary">
            +{daysPastDue} {daysPastDue === 1 ? 'day' : 'days'}
          </Text>
        )}
      </Box>

      {/* Calm Title & Reassurance */}
      <Text variant="h3" color="textPrimary" marginBottom="xs">
        {title}
      </Text>
      <Text variant="bodySmall" color="textSecondary" marginBottom="m">
        {body}
      </Text>

      {/* Explicit "Not born yet" confirmation control */}
      {confirmed ? (
        <Box
          flexDirection="row"
          alignItems="center"
          gap="s"
          backgroundColor="successSoft"
          borderRadius="l"
          padding="m"
          marginBottom="s"
        >
          <CheckCircleIcon size={20} color={theme.colors.success} weight="fill" />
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
          accessibilityLabel={notYetLabel}
          style={{ marginBottom: 12 }}
        >
          <Box
            flexDirection="row"
            alignItems="center"
            justifyContent="center"
            gap="xs"
            backgroundColor="primaryLight"
            borderWidth={1}
            borderColor="primary"
            borderRadius="l"
            paddingVertical="s"
            paddingHorizontal="m"
            opacity={isSaving ? 0.6 : 1}
          >
            <HandHeartIcon size={18} color={theme.colors.primary} weight="fill" />
            <Text variant="buttonSmall" color="primaryDark">
              {isSaving ? 'Saving...' : notYetLabel}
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
              backgroundColor={item.urgent ? 'errorSoft' : 'mainBackground'}
              borderRadius="m"
              padding="m"
              borderWidth={1}
              borderColor={item.urgent ? 'error' : 'border'}
            >
              <Box flexDirection="row" alignItems="center" gap="xs" marginBottom="xs">
                {item.urgent && (
                  <WarningCircleIcon size={16} color={theme.colors.error} weight="fill" />
                )}
                <Text
                  variant="bodySmall"
                  weight="semibold"
                  color={item.urgent ? 'error' : 'textPrimary'}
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
