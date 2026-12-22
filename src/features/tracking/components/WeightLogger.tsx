import React, { useEffect, useMemo, useState } from 'react';
import { TextInput, Keyboard, Alert } from 'react-native';
import Svg, { Circle, Line, Path, Polygon, Text as SvgText } from 'react-native-svg';
import { useTheme } from '@shopify/restyle';
import { LinearGradient } from 'expo-linear-gradient';
import { CheckCircleIcon, PersonIcon } from 'phosphor-react-native';
import { Card, Box, Text } from '@/theme/restyleComponents';
import { Button } from '@/components/ui/Button';
import { useTrackingStore } from '@/stores/trackingStore';
import { trackingService } from '../services/trackingService';
import { useAuthStore } from '@/stores/authStore';
import { type Theme, GRADIENTS } from '@/theme/theme';
import { inputTextStyle, TYPE_SCALE } from '@/theme/typography';
import {
  calculateBmi,
  formatWeight,
  fromKg,
  getBmiCategory,
  getExpectedGainAtWeek,
  getWeightGainTargetRange,
  toKg,
} from '@/utils/weight';
import { usePregnancyWeek } from '@/hooks/usePregnancyWeek';

export function WeightLogger() {
  const theme = useTheme<Theme>();
  const user = useAuthStore((s) => s.user);
  const { currentWeek, babyCount, isMultiple } = usePregnancyWeek();
  const { todayWeight, weightLogs, weightUnit, addWeightLog, setWeightLogs } = useTrackingStore();
  const [weightInput, setWeightInput] = useState(
    todayWeight !== null ? String(Number(fromKg(todayWeight, weightUnit).toFixed(1))) : ''
  );
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (todayWeight !== null) {
      setWeightInput(String(Number(fromKg(todayWeight, weightUnit).toFixed(1))));
    }
  }, [todayWeight, weightUnit]);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    trackingService
      .listWeightLogs(user.id)
      .then((logs) => {
        if (active && logs.length > 0) setWeightLogs(logs);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id, setWeightLogs]);

  const handleSave = async () => {
    const w = parseFloat(weightInput);
    if (isNaN(w) || w <= 0) return;

    const kg = toKg(w, weightUnit);
    setIsSaving(true);
    Keyboard.dismiss();

    if (user?.id) {
      try {
        const log = await trackingService.logWeight(user.id, kg, currentWeek);
        addWeightLog(log);
      } catch (err) {
        console.warn('Failed to save weight log', err);
        Alert.alert('Not saved', 'Could not save your weight. Check your connection and try again.');
      }
    }
    setIsSaving(false);
  };

  const preWeight = user?.pre_pregnancy_weight_kg ?? null;
  const heightCm = user?.height_cm ?? null;
  const targetRange = useMemo(() => {
    if (!preWeight || !heightCm) return null;
    const bmi = calculateBmi(preWeight, heightCm);
    if (!bmi) return null;
    return getWeightGainTargetRange(getBmiCategory(bmi), babyCount);
  }, [preWeight, heightCm, babyCount]);

  const chartData = useMemo(() => {
    const sorted = [...weightLogs].sort((a, b) => a.pregnancy_week - b.pregnancy_week);
    if (!sorted.length && !targetRange) return null;

    const chartW = 280;
    const chartH = 132;
    const padL = 34;
    const padR = 12;
    const padT = 12;
    const padB = 24;
    const innerW = chartW - padL - padR;
    const innerH = chartH - padT - padB;
    const maxWeek = babyCount === 2 ? 38 : babyCount === 3 ? 35 : 40;
    const minWeek = 4;

    const toGainKg = (kg: number) => (preWeight ? kg - preWeight : kg);
    const pointValues = sorted.map((p) => toGainKg(p.weight_kg));
    const maxBand = targetRange ? targetRange.maxKg : 0;
    const minYRaw = Math.min(...pointValues, 0, targetRange ? 0 : Math.min(...pointValues));
    const maxYRaw = Math.max(...pointValues, maxBand, minYRaw + 2);
    const ySpan = Math.max(1, maxYRaw - minYRaw);

    const x = (week: number) =>
      padL + ((Math.max(minWeek, Math.min(maxWeek, week)) - minWeek) / Math.max(1, maxWeek - minWeek)) * innerW;
    const y = (val: number) => padT + innerH - ((val - minYRaw) / ySpan) * innerH;

    let bandPolygon = '';
    if (targetRange && preWeight) {
      const weeks = [4, 13, 20, 28, Math.min(maxWeek, targetRange.targetWeek)];
      const upper = weeks.map((w) => `${x(w).toFixed(1)},${y(getExpectedGainAtWeek(w, targetRange).maxKg).toFixed(1)}`);
      const lower = [...weeks]
        .reverse()
        .map((w) => `${x(w).toFixed(1)},${y(getExpectedGainAtWeek(w, targetRange).minKg).toFixed(1)}`);
      bandPolygon = [...upper, ...lower].join(' ');
    }

    const linePath = sorted
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${x(p.pregnancy_week).toFixed(1)} ${y(toGainKg(p.weight_kg)).toFixed(1)}`)
      .join(' ');

    return {
      chartW,
      chartH,
      padL,
      padT,
      innerH,
      maxWeek,
      minWeek,
      minYRaw,
      maxYRaw,
      bandPolygon,
      linePath,
      dots: sorted.map((p) => ({
        id: p.id,
        cx: x(p.pregnancy_week),
        cy: y(toGainKg(p.weight_kg)),
      })),
      x,
      y,
      showGain: Boolean(preWeight),
    };
  }, [weightLogs, targetRange, preWeight, babyCount]);

  return (
    <Card
      variant="elevated"
      marginBottom="m"
      style={{ borderRadius: 20, overflow: 'hidden' }}
    >
      <LinearGradient
        colors={[theme.colors.surfaceElevated, theme.colors.coralLight]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 20 }}
      />

      <Box flexDirection="row" alignItems="center" marginBottom="s">
        <Box
          width={36}
          height={36}
          borderRadius="full"
          alignItems="center"
          justifyContent="center"
          style={{ overflow: 'hidden' }}
        >
          <LinearGradient
            colors={GRADIENTS.coral}
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <PersonIcon size={18} color="#FFFFFF" weight="fill" />
          </LinearGradient>
        </Box>
        <Box marginLeft="s" flex={1}>
          <Text variant="h3">Weight Log</Text>
          <Text variant="caption" color="textSecondary">
            {isMultiple
              ? `${babyCount === 2 ? 'Twin' : 'Triplet'} weight trend tracking`
              : 'Track your weight trend across pregnancy'}
          </Text>
        </Box>
      </Box>

      <Box flexDirection="row" alignItems="center" marginTop="s">
        <Box
          flex={1}
          flexDirection="row"
          alignItems="center"
          borderWidth={1}
          borderColor="border"
          borderRadius="m"
          paddingHorizontal="m"
          marginRight="s"
          backgroundColor="surfaceFrosted"
          style={{ borderRadius: 14, height: 48 }}
        >
          <TextInput
            style={{
              ...inputTextStyle,
              flex: 1,
              color: theme.colors.textPrimary,
              paddingVertical: 12,
            }}
            placeholder={weightUnit === 'lbs' ? 'e.g. 150' : 'e.g. 68.5'}
            placeholderTextColor={theme.colors.textMuted}
            keyboardType="numeric"
            value={weightInput}
            onChangeText={setWeightInput}
            maxLength={5}
          />
          <Text variant="body" color="textSecondary">
            {weightUnit}
          </Text>
        </Box>
        <Button
          variant="primary"
          title="Save"
          onPress={handleSave}
          loading={isSaving}
          disabled={!weightInput || isSaving}
        />
      </Box>

      {todayWeight !== null && (
        <Box
          flexDirection="row"
          alignItems="center"
          marginTop="s"
          backgroundColor="secondaryLight"
          borderRadius="full"
          paddingHorizontal="m"
          paddingVertical="xs"
          alignSelf="flex-start"
        >
          <CheckCircleIcon size={16} color={theme.colors.secondary} weight="fill" />
          <Text variant="caption" color="secondary" weight="semibold" marginLeft="xs">
            Logged today: {formatWeight(todayWeight, weightUnit)}
          </Text>
        </Box>
      )}

      {/* SVG Weight Gain Trend Chart */}
      {chartData && (
        <Box
          marginTop="m"
          backgroundColor="surfaceFrosted"
          borderRadius="l"
          padding="s"
          borderWidth={1}
          borderColor="border"
          alignItems="center"
        >
          <Box width="100%" flexDirection="row" justifyContent="space-between" paddingHorizontal="xs" marginBottom="xs">
            <Text variant="micro" weight="bold" color="textSecondary">
              {chartData.showGain ? `WEIGHT GAIN (${weightUnit.toUpperCase()})` : `WEIGHT TREND (${weightUnit.toUpperCase()})`}
            </Text>
            {targetRange && (
              <Text variant="micro" color="secondary">
                {formatWeight(targetRange.minKg, weightUnit)}–{formatWeight(targetRange.maxKg, weightUnit)}
              </Text>
            )}
          </Box>

          <Svg width="100%" height={chartData.chartH} viewBox={`0 0 ${chartData.chartW} ${chartData.chartH}`}>
            <Line
              x1={chartData.padL}
              y1={chartData.padT + chartData.innerH}
              x2={chartData.chartW - 12}
              y2={chartData.padT + chartData.innerH}
              stroke={theme.colors.border}
              strokeWidth={1}
            />
            {chartData.bandPolygon ? (
              <Polygon points={chartData.bandPolygon} fill="#48BB78" fillOpacity={0.18} />
            ) : null}
            {chartData.linePath ? (
              <Path d={chartData.linePath} fill="none" stroke={theme.colors.coral} strokeWidth={2.5} />
            ) : null}
            {chartData.dots.map((dot) => (
              <Circle key={dot.id} cx={dot.cx} cy={dot.cy} r={3.5} fill={theme.colors.coral} />
            ))}
            <SvgText x={2} y={chartData.padT + 8} fill={theme.colors.textMuted} fontSize={TYPE_SCALE.micro.fontSize}>
              {Number(fromKg(chartData.maxYRaw, weightUnit).toFixed(0))}
            </SvgText>
            <SvgText x={2} y={chartData.padT + chartData.innerH} fill={theme.colors.textMuted} fontSize={TYPE_SCALE.micro.fontSize}>
              {Number(fromKg(chartData.minYRaw, weightUnit).toFixed(0))}
            </SvgText>
            <SvgText x={chartData.padL} y={chartData.chartH - 6} fill={theme.colors.textMuted} fontSize={TYPE_SCALE.micro.fontSize}>
              W{chartData.minWeek}
            </SvgText>
            <SvgText x={chartData.chartW - 32} y={chartData.chartH - 6} fill={theme.colors.textMuted} fontSize={TYPE_SCALE.micro.fontSize}>
              W{chartData.maxWeek}
            </SvgText>
          </Svg>

          <Text variant="micro" color="textMuted" marginTop="xs" textAlign="center">
            {targetRange
              ? targetRange.note
              : babyCount === 3
                ? 'There is no standardized IOM weight-gain curve for triplets. Ask your provider for an individualized target.'
                : 'Add pre-pregnancy weight and height in Settings to show optional IOM reference bands.'}
          </Text>
        </Box>
      )}
    </Card>
  );
}
