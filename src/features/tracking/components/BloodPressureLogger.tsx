import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Keyboard, TextInput } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { useTheme } from '@shopify/restyle';
import { LinearGradient } from 'expo-linear-gradient';
import { HeartbeatIcon, TrashIcon, WarningCircleIcon } from 'phosphor-react-native';
import { Box, Card, Text } from '@/theme/restyleComponents';
import { Button } from '@/components/ui/Button';
import { Touchable } from '@/components/primitives/Touchable';
import { useAuthStore } from '@/stores/authStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { usePregnancyWeek } from '@/hooks/usePregnancyWeek';
import { trackingService } from '../services/trackingService';
import {
  BP_POSITION_OPTIONS,
  classifyBloodPressure,
  formatBloodPressure,
  getBloodPressureNotice,
  PREECLAMPSIA_SYMPTOM_OPTIONS,
} from '@/utils/bloodPressure';
import { formatLogTimestamp } from '@/utils/date';
import { type BloodPressureLog, type BloodPressurePosition } from '@/types/database';
import { type Theme } from '@/theme/theme';
import { inputTextStyle, TYPE_SCALE } from '@/theme/typography';

export function BloodPressureLogger() {
  const theme = useTheme<Theme>();
  const user = useAuthStore((s) => s.user);
  const { currentWeek } = usePregnancyWeek();
  const { bloodPressureLogs, addBloodPressureLog, removeBloodPressureLog, setBloodPressureLogs } = useTrackingStore();

  const [systolicInput, setSystolicInput] = useState('');
  const [diastolicInput, setDiastolicInput] = useState('');
  const [pulseInput, setPulseInput] = useState('');
  const [position, setPosition] = useState<BloodPressurePosition>('seated');
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    trackingService
      .listBloodPressureLogs(user.id)
      .then((logs) => {
        if (active && logs.length > 0) setBloodPressureLogs(logs);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id, setBloodPressureLogs]);

  const toggleSymptom = (item: string) => {
    setSymptoms((prev) => (prev.includes(item) ? prev.filter((s) => s !== item) : [...prev, item]));
  };

  const handleSave = async () => {
    const sys = parseInt(systolicInput, 10);
    const dia = parseInt(diastolicInput, 10);
    const pulse = pulseInput.trim() ? parseInt(pulseInput, 10) : null;

    if (!Number.isFinite(sys) || !Number.isFinite(dia) || sys < 50 || sys > 280 || dia < 30 || dia > 180) {
      Alert.alert('Check reading', 'Enter valid systolic and diastolic values in mmHg.');
      return;
    }
    if (sys <= dia) {
      Alert.alert('Check reading', 'Systolic (top number) must be higher than diastolic (bottom number).');
      return;
    }
    if (pulse !== null && (!Number.isFinite(pulse) || pulse < 30 || pulse > 240)) {
      Alert.alert('Check pulse', 'Enter a valid pulse rate between 30 and 240 bpm.');
      return;
    }

    setIsSaving(true);
    Keyboard.dismiss();

    try {
      if (user?.id) {
        const log = await trackingService.logBloodPressure(user.id, sys, dia, currentWeek, {
          pulseBpm: pulse,
          position,
          symptoms,
        });
        addBloodPressureLog(log);
      }

      const level = classifyBloodPressure(sys, dia, symptoms);
      const notice = getBloodPressureNotice(level);
      if (notice) {
        Alert.alert(notice.title, notice.body);
      }

      setSystolicInput('');
      setDiastolicInput('');
      setPulseInput('');
      setSymptoms([]);
    } catch (err) {
      console.warn('Failed to save BP log', err);
      Alert.alert('Not saved', 'Could not save this reading. Check your connection and try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = (row: BloodPressureLog) => {
    if (!user?.id) return;
    Alert.alert('Delete reading', `Remove ${row.systolic_mmhg}/${row.diastolic_mmhg} mmHg?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await trackingService.deleteBloodPressure(user.id, row.id);
            removeBloodPressureLog(row.id);
          } catch {
            Alert.alert('Not deleted', 'Could not remove this reading right now.');
          }
        },
      },
    ]);
  };

  const latestNotice = useMemo(() => {
    const latest = bloodPressureLogs[0];
    if (!latest) return null;
    const level = classifyBloodPressure(latest.systolic_mmhg, latest.diastolic_mmhg, latest.symptoms);
    const notice = getBloodPressureNotice(level);
    return notice ? { ...notice, urgent: level === 'urgent_seek_care' } : null;
  }, [bloodPressureLogs]);

  const sparkline = useMemo(() => {
    const rows = [...bloodPressureLogs].slice(0, 12).reverse();
    if (rows.length < 2) return null;
    const w = 280;
    const h = 104;
    const padL = 28;
    const padR = 10;
    const padT = 10;
    const padB = 18;
    const innerW = w - padL - padR;
    const innerH = h - padT - padB;
    const minVal = Math.min(50, ...rows.map((r) => r.diastolic_mmhg)) - 5;
    const maxVal = Math.max(165, ...rows.map((r) => r.systolic_mmhg)) + 5;
    const span = Math.max(1, maxVal - minVal);
    const x = (i: number) => padL + (i / (rows.length - 1)) * innerW;
    const y = (v: number) => padT + innerH - ((v - minVal) / span) * innerH;

    return {
      w,
      h,
      padL,
      padR,
      y140: y(140),
      y90: y(90),
      sysPath: rows.map((r, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(1)} ${y(r.systolic_mmhg).toFixed(1)}`).join(' '),
      diaPath: rows.map((r, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(1)} ${y(r.diastolic_mmhg).toFixed(1)}`).join(' '),
      rows: rows.map((r, i) => ({ id: r.id, cx: x(i), sy: y(r.systolic_mmhg), dy: y(r.diastolic_mmhg) })),
    };
  }, [bloodPressureLogs]);

  return (
    <Card variant="elevated" marginBottom="m" style={{ borderRadius: 20, overflow: 'hidden' }}>
      <LinearGradient
        colors={[theme.colors.surfaceElevated, theme.colors.peachSubtle]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 20 }}
      />

      <Box flexDirection="row" alignItems="center" marginBottom="s">
        <Box
          width={36}
          height={36}
          borderRadius="full"
          backgroundColor="coral"
          alignItems="center"
          justifyContent="center"
        >
          <HeartbeatIcon size={18} color="#FFFFFF" weight="fill" />
        </Box>
        <Box marginLeft="s" flex={1}>
          <Text variant="h3">Blood Pressure Log</Text>
          <Text variant="caption" color="textSecondary">
            Hypertension & preeclampsia symptom diary
          </Text>
        </Box>
      </Box>

      {latestNotice && (
        <Box
          backgroundColor="surfaceFrosted"
          borderRadius="l"
          padding="m"
          borderWidth={1}
          borderColor={latestNotice.urgent ? 'error' : 'warning'}
          marginBottom="m"
        >
          <Box flexDirection="row" alignItems="center" gap="xs" marginBottom="xs">
            <WarningCircleIcon
              size={16}
              color={latestNotice.urgent ? theme.colors.error : theme.colors.warning}
              weight="fill"
            />
            <Text variant="caption" weight="bold" color={latestNotice.urgent ? 'error' : 'warning'}>
              {latestNotice.title}
            </Text>
          </Box>
          <Text variant="micro" color="textSecondary">
            {latestNotice.body}
          </Text>
        </Box>
      )}

      {/* Inputs */}
      <Box flexDirection="row" gap="s" marginBottom="s">
        <Box flex={1} borderWidth={1} borderColor="border" borderRadius="m" paddingHorizontal="m" backgroundColor="surfaceFrosted">
          <TextInput
            style={{ ...inputTextStyle, color: theme.colors.textPrimary, paddingVertical: 11 }}
            placeholder="Sys (120)"
            placeholderTextColor={theme.colors.textMuted}
            keyboardType="number-pad"
            value={systolicInput}
            onChangeText={setSystolicInput}
            maxLength={3}
            accessibilityLabel="Systolic blood pressure"
          />
        </Box>
        <Box flex={1} borderWidth={1} borderColor="border" borderRadius="m" paddingHorizontal="m" backgroundColor="surfaceFrosted">
          <TextInput
            style={{ ...inputTextStyle, color: theme.colors.textPrimary, paddingVertical: 11 }}
            placeholder="Dia (80)"
            placeholderTextColor={theme.colors.textMuted}
            keyboardType="number-pad"
            value={diastolicInput}
            onChangeText={setDiastolicInput}
            maxLength={3}
            accessibilityLabel="Diastolic blood pressure"
          />
        </Box>
        <Box flex={0.9} borderWidth={1} borderColor="border" borderRadius="m" paddingHorizontal="m" backgroundColor="surfaceFrosted">
          <TextInput
            style={{ ...inputTextStyle, color: theme.colors.textPrimary, paddingVertical: 11 }}
            placeholder="Pulse"
            placeholderTextColor={theme.colors.textMuted}
            keyboardType="number-pad"
            value={pulseInput}
            onChangeText={setPulseInput}
            maxLength={3}
            accessibilityLabel="Pulse bpm optional"
          />
        </Box>
      </Box>

      {/* Position */}
      <Box flexDirection="row" gap="xs" marginBottom="s">
        {BP_POSITION_OPTIONS.map((opt) => {
          const selected = position === opt.value;
          return (
            <Touchable key={opt.value} onPress={() => setPosition(opt.value)}>
              <Box
                paddingHorizontal="m"
                paddingVertical="xs"
                borderRadius="full"
                borderWidth={1}
                backgroundColor={selected ? 'coral' : 'surfaceFrosted'}
                borderColor={selected ? 'coral' : 'border'}
              >
                <Text variant="micro" weight={selected ? 'bold' : 'regular'} color={selected ? 'textInverse' : 'textSecondary'}>
                  {opt.label}
                </Text>
              </Box>
            </Touchable>
          );
        })}
      </Box>

      {/* Preeclampsia warning symptom cross-check */}
      <Text variant="micro" weight="bold" color="textSecondary" marginBottom="xs">
        ANY WARNING SYMPTOMS? (OPTIONAL)
      </Text>
      <Box flexDirection="row" flexWrap="wrap" gap="xs" marginBottom="m">
        {PREECLAMPSIA_SYMPTOM_OPTIONS.map((sym) => {
          const selected = symptoms.includes(sym);
          return (
            <Touchable key={sym} onPress={() => toggleSymptom(sym)}>
              <Box
                paddingHorizontal="s"
                paddingVertical="xs"
                borderRadius="full"
                borderWidth={1}
                backgroundColor={selected ? 'primaryLight' : 'surfaceFrosted'}
                borderColor={selected ? 'primary' : 'border'}
              >
                <Text variant="micro" weight={selected ? 'bold' : 'regular'} color={selected ? 'primaryDark' : 'textSecondary'}>
                  {sym}
                </Text>
              </Box>
            </Touchable>
          );
        })}
      </Box>

      <Button
        title="Log Blood Pressure"
        onPress={handleSave}
        loading={isSaving}
        disabled={!systolicInput || !diastolicInput || isSaving}
        variant="primary"
        size="sm"
      />

      {/* Trend sparkline */}
      {sparkline && (
        <Box marginTop="m" backgroundColor="surfaceFrosted" borderRadius="l" padding="s" borderWidth={1} borderColor="border">
          <Text variant="micro" weight="bold" color="textSecondary" marginBottom="xs">
            RECENT TREND (DASHED = 140/90 REF)
          </Text>
          <Svg width="100%" height={sparkline.h} viewBox={`0 0 ${sparkline.w} ${sparkline.h}`}>
            <Line
              x1={sparkline.padL}
              y1={sparkline.y140}
              x2={sparkline.w - sparkline.padR}
              y2={sparkline.y140}
              stroke={theme.colors.error}
              strokeOpacity={0.45}
              strokeDasharray="4 3"
              strokeWidth={1}
            />
            <Line
              x1={sparkline.padL}
              y1={sparkline.y90}
              x2={sparkline.w - sparkline.padR}
              y2={sparkline.y90}
              stroke={theme.colors.warning}
              strokeOpacity={0.45}
              strokeDasharray="4 3"
              strokeWidth={1}
            />
            <Path d={sparkline.sysPath} fill="none" stroke={theme.colors.coral} strokeWidth={2} />
            <Path d={sparkline.diaPath} fill="none" stroke={theme.colors.info} strokeWidth={2} />
            {sparkline.rows.map((pt) => (
              <React.Fragment key={pt.id}>
                <Circle cx={pt.cx} cy={pt.sy} r={3} fill={theme.colors.coral} />
                <Circle cx={pt.cx} cy={pt.dy} r={3} fill={theme.colors.info} />
              </React.Fragment>
            ))}
            <SvgText x={0} y={sparkline.y140 + 3} fill={theme.colors.textMuted} fontSize={TYPE_SCALE.micro.fontSize}>140</SvgText>
            <SvgText x={4} y={sparkline.y90 + 3} fill={theme.colors.textMuted} fontSize={TYPE_SCALE.micro.fontSize}>90</SvgText>
          </Svg>
        </Box>
      )}

      {/* History */}
      {bloodPressureLogs.length > 0 && (
        <Box marginTop="m" paddingTop="m" borderTopWidth={1} borderColor="border" gap="xs">
          <Text variant="label" color="textSecondary" marginBottom="xs">
            Recent Blood Pressure Readings
          </Text>
          {bloodPressureLogs.slice(0, 5).map((row) => {
            const level = classifyBloodPressure(row.systolic_mmhg, row.diastolic_mmhg, row.symptoms);
            const flagColor =
              level === 'urgent_seek_care'
                ? theme.colors.error
                : level === 'high_call_provider'
                  ? theme.colors.warning
                  : theme.colors.secondary;
            return (
              <Box
                key={row.id}
                flexDirection="row"
                alignItems="center"
                justifyContent="space-between"
                backgroundColor="surfaceFrosted"
                borderRadius="m"
                paddingHorizontal="m"
                paddingVertical="s"
                borderWidth={1}
                borderColor="border"
              >
                <Box flex={1} marginRight="s">
                  <Box flexDirection="row" alignItems="center" gap="xs" flexWrap="wrap">
                    <Text variant="bodySmall" weight="bold" color="textPrimary">
                      {formatBloodPressure(row.systolic_mmhg, row.diastolic_mmhg, row.pulse_bpm)}
                    </Text>
                    {level !== 'normal' && (
                      <Text variant="micro" weight="bold" style={{ color: flagColor }}>
                        {level === 'urgent_seek_care' ? 'Urgent check' : level === 'high_call_provider' ? 'Call provider' : 'Elevated'}
                      </Text>
                    )}
                  </Box>
                  <Text variant="micro" color="textMuted">
                    {formatLogTimestamp(row.logged_at)}
                    {row.symptoms.length ? ` · ${row.symptoms.join(', ')}` : ''}
                  </Text>
                </Box>
                <Touchable onPress={() => handleDelete(row)} accessibilityLabel="Delete blood pressure reading">
                  <TrashIcon size={15} color={theme.colors.textMuted} />
                </Touchable>
              </Box>
            );
          })}
        </Box>
      )}

      <Text variant="micro" color="textMuted" marginTop="s">
        Self-logged diary only — not a clinical monitoring device. General pregnancy reference thresholds (140/90 and 160/110 mmHg) do not replace evaluation by your care team.
      </Text>
    </Card>
  );
}
