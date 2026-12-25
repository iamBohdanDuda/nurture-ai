import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@shopify/restyle';
import { CheckIcon, XIcon } from 'phosphor-react-native';
import { Text } from '@/theme/restyleComponents';
import { useAuthStore } from '@/stores/authStore';
import { formatGlucose, getGlucoseContextLabel } from '@/utils/glucose';
import { formatBloodPressure } from '@/utils/bloodPressure';
import { formatLogTimestamp } from '@/utils/date';
import { parseHealthLogProposal, type BloodPressureProposalPayload, type GlucoseProposalPayload } from '../utils/healthLogProposal';
import { type HealthLogProposal } from '@/types/database';
import { type Theme } from '@/theme/theme';

type Props = {
  proposals: HealthLogProposal[];
  onConfirm: (proposals: HealthLogProposal[]) => Promise<void>;
  onDismiss: (proposals: HealthLogProposal[]) => Promise<void>;
};

/** One confirmation card per assistant message; nothing is logged until the user taps confirm. */
export function HealthLogProposalCard({ proposals, onConfirm, onDismiss }: Props) {
  const theme = useTheme<Theme>();
  const glucoseUnit = useAuthStore((s) => s.user?.glucose_unit ?? 'mg/dL');
  const [busy, setBusy] = useState(false);

  const items = proposals.flatMap((proposal) => {
    const payload = parseHealthLogProposal(proposal);
    if (!payload) return [];
    const label = proposal.kind === 'glucose'
      ? `Blood glucose: ${formatGlucose((payload as GlucoseProposalPayload).value_mgdl, glucoseUnit)} · ${getGlucoseContextLabel((payload as GlucoseProposalPayload).context)}`
      : `Blood pressure: ${formatBloodPressure(
          (payload as BloodPressureProposalPayload).systolic_mmhg,
          (payload as BloodPressureProposalPayload).diastolic_mmhg,
          (payload as BloodPressureProposalPayload).pulse_bpm
        )}`;
    return [{
      proposal,
      label,
      when: payload.logged_at ? formatLogTimestamp(payload.logged_at) : '',
    }];
  });
  if (!items.length) return null;

  const pending = items.map((item) => item.proposal).filter((proposal) => proposal.status === 'pending');
  const multiple = items.length > 1;
  const anyConfirmed = proposals.some((proposal) => proposal.status === 'confirmed');

  const run = async (action: () => Promise<void>, failureTitle: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } catch (err: any) {
      Alert.alert(failureTitle, err?.message || 'Please check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.colors.surfaceElevated, borderColor: theme.colors.border },
      ]}
    >
      <Text variant="caption" weight="semibold" color="textSecondary">
        AI-detected {multiple ? 'readings' : 'reading'}
      </Text>
      {items.map((item) => (
        <Text
          key={item.proposal.id}
          variant="bodySmall"
          weight="semibold"
          color="textPrimary"
          marginTop="xs"
        >
          {item.label}{item.when ? ` · ${item.when}` : ''}
        </Text>
      ))}
      {pending.length > 0 ? (
        <View style={styles.actions}>
          <Pressable
            onPress={() => run(() => onDismiss(pending), 'Could not dismiss reading')}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={multiple ? 'Dismiss all readings' : 'Dismiss reading'}
            style={[styles.button, { borderColor: theme.colors.border }]}
          >
            <XIcon size={14} color={theme.colors.textMuted} />
            <Text variant="caption" weight="semibold" color="textSecondary" style={{ marginLeft: 4 }}>
              Dismiss
            </Text>
          </Pressable>
          <Pressable
            onPress={() => run(() => onConfirm(pending), 'Could not save reading')}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={multiple ? 'Confirm and save all readings' : 'Confirm and save reading'}
            style={[styles.button, { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary }]}
          >
            <CheckIcon size={14} color={theme.colors.textInverse} />
            <Text variant="caption" weight="semibold" color="textInverse" style={{ marginLeft: 4 }}>
              {busy ? 'Saving...' : `Confirm & save${multiple ? ' all' : ''}`}
            </Text>
          </Pressable>
        </View>
      ) : (
        <Text variant="caption" color="textMuted" marginTop="s">
          {anyConfirmed ? 'Saved to tracking logs' : 'Dismissed'}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginLeft: 8,
    marginBottom: 6,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    maxWidth: '92%',
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
  },
});
