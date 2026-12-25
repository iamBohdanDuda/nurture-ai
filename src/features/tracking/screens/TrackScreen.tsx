import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { BellIcon, FileTextIcon } from 'phosphor-react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { useTheme } from '@shopify/restyle';
import { Screen } from '@/components/layout/Screen';
import { Box, Text } from '@/theme/restyleComponents';
import { Touchable } from '@/components/primitives/Touchable';
import { useTrackingStore } from '@/stores/trackingStore';
import { useAuthStore } from '@/stores/authStore';
import { usePregnancyWeek } from '@/hooks/usePregnancyWeek';
import { hasGdmCondition, hasHypertensionCondition } from '@/utils/pregnancy';
import { type Theme } from '@/theme/theme';

import { TrackingSummaryHeader } from '../components/TrackingSummaryHeader';
import { WeeklyAveragesWidget } from '../components/WeeklyAveragesWidget';
import { WaterTracker } from '../components/WaterTracker';
import { VitaminChecklist } from '../components/VitaminChecklist';
import { SymptomLogger } from '../components/SymptomLogger';
import { WeightLogger } from '../components/WeightLogger';
import { MealScanner } from '../components/MealScanner';
import { KickCounter } from '../components/KickCounter';
import { GlucoseLogger } from '../components/GlucoseLogger';
import { BloodPressureLogger } from '../components/BloodPressureLogger';

const TABS = [
  { id: 'all', label: 'All' },
  { id: 'glucose', label: 'Glucose' },
  { id: 'bp', label: 'BP' },
  { id: 'symptoms', label: 'Symptoms' },
  { id: 'meals', label: 'Nutrition' },
  { id: 'kicks', label: 'Kicks' },
  { id: 'weight', label: 'Weight' },
] as const;

type TrackTab = (typeof TABS)[number]['id'];
type ScrollTarget = 'top' | 'tabs' | 'weight';

const VALID_TABS = new Set<TrackTab>(TABS.map((tab) => tab.id));

function parseTrackTab(raw?: string): TrackTab {
  if (raw && VALID_TABS.has(raw as TrackTab)) {
    return raw as TrackTab;
  }
  return 'all';
}

export function TrackScreen() {
  const theme = useTheme<Theme>();
  const user = useAuthStore((s) => s.user);
  const { isPausedLoss } = usePregnancyWeek();
  const { checkAndResetIfNewDay } = useTrackingStore();
  const prioritizeGlucose = hasGdmCondition(user?.health_conditions);
  const prioritizeBp = hasHypertensionCondition(user?.health_conditions);
  const params = useLocalSearchParams<{ tab?: string; section?: string; focus?: string }>();
  const [selectedTab, setSelectedTab] = useState<TrackTab>(() => parseTrackTab(params.tab));
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const tabsYRef = useRef<number | null>(null);
  const trackersYRef = useRef<number | null>(null);
  const weightYRef = useRef<number | null>(null);
  const pendingScrollRef = useRef<ScrollTarget | null>(null);
  const filtersRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const filterXRef = useRef<Partial<Record<TrackTab, number>>>({});

  // A shortcut can open a filter that sits off screen, as if nothing were selected.
  const showFilter = useCallback((tab: TrackTab) => {
    const x = filterXRef.current[tab];
    if (x !== undefined) filtersRef.current?.scrollTo({ x: Math.max(0, x - 40), animated: true });
  }, []);

  useEffect(() => showFilter(selectedTab), [selectedTab, showFilter]);

  const tryScroll = useCallback((target: ScrollTarget) => {
    if (!scrollRef.current) return;
    if (target === 'top') {
      scrollRef.current.scrollTo({ y: 0, animated: true });
      pendingScrollRef.current = null;
      return;
    }
    if (target === 'tabs' && tabsYRef.current !== null) {
      scrollRef.current.scrollTo({ y: Math.max(0, tabsYRef.current - 12), animated: true });
      pendingScrollRef.current = null;
      return;
    }
    if (target === 'weight' && trackersYRef.current !== null && weightYRef.current !== null) {
      scrollRef.current.scrollTo({
        y: Math.max(0, trackersYRef.current + weightYRef.current - 12),
        animated: true,
      });
      pendingScrollRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!params.tab && !params.section && !params.focus) return;

    const nextTab = params.section === 'weight' ? 'weight' : parseTrackTab(params.tab);
    setSelectedTab(nextTab);

    const target: ScrollTarget =
      params.section === 'weight'
        ? 'weight'
        : nextTab === 'all'
          ? 'top'
          : 'tabs';
    pendingScrollRef.current = target;
    const frame = requestAnimationFrame(() => tryScroll(target));
    return () => cancelAnimationFrame(frame);
  }, [params.tab, params.section, params.focus, tryScroll]);

  useEffect(() => {
    checkAndResetIfNewDay();
  }, [checkAndResetIfNewDay]);

  return (
    <Screen scrollRef={scrollRef} scrollable safeTop padded={false} backgroundColor="mainBackground">
      <Box paddingBottom="l">
        {/* Header */}
        <Animated.View entering={FadeInDown.duration(400).delay(80)}>
          <Box paddingHorizontal="m" marginBottom="m" paddingTop="s" flexDirection="row" alignItems="flex-start">
            <Box flex={1}>
              <Text variant="overline" color="textSecondary">
                DAILY LOGS
              </Text>
              <Text variant="h1" color="textPrimary" marginTop="xs">
                Health & Wellness
              </Text>
              <Text variant="bodySmall" color="textSecondary" marginTop="xs">
                {user?.first_name?.trim()
                  ? `Log daily metrics to support your care, ${user.first_name.trim()}`
                  : 'Log daily metrics and export reports for your provider'}
              </Text>
            </Box>
            <Box flexDirection="row" gap="xs">
              <Touchable
                onPress={() => router.push('/(modals)/doctor-report' as any)}
                activeScale={0.9}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityLabel="Doctor report export"
              >
                <Box
                  width={40}
                  height={40}
                  borderRadius="full"
                  backgroundColor="surfaceElevated"
                  borderWidth={1}
                  borderColor="border"
                  alignItems="center"
                  justifyContent="center"
                >
                  <FileTextIcon size={19} color={theme.colors.primary} weight="fill" />
                </Box>
              </Touchable>
              <Touchable
                onPress={() => router.push('/(modals)/reminders')}
                activeScale={0.9}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityLabel="Reminders and insights"
              >
                <Box
                  width={40}
                  height={40}
                  borderRadius="full"
                  backgroundColor="surfaceElevated"
                  borderWidth={1}
                  borderColor="border"
                  alignItems="center"
                  justifyContent="center"
                >
                  <BellIcon size={19} color={theme.colors.primary} weight="fill" />
                </Box>
              </Touchable>
            </Box>
          </Box>
        </Animated.View>

        {isPausedLoss && (
          <Box paddingHorizontal="m" marginBottom="m">
            <Box
              backgroundColor="warmSurfaceSoft"
              borderRadius="l"
              padding="m"
              borderWidth={1}
              borderColor="border"
            >
              <Text variant="bodySmall" weight="semibold" color="textPrimary">
                Your timeline is paused
              </Text>
              <Text variant="caption" color="textSecondary" marginTop="xs">
                Prenatal reminders and kick targets are paused. Previous logs remain available to view or export via Doctor Report.
              </Text>
            </Box>
          </Box>
        )}

        {/* Daily Summary Rings */}
        <Animated.View entering={FadeInUp.duration(400).delay(150)}>
          <Box paddingHorizontal="m">
            <TrackingSummaryHeader />
          </Box>
        </Animated.View>

        {/* 7-Day Averages Widget */}
        <Animated.View entering={FadeInUp.duration(400).delay(180)}>
          <Box paddingHorizontal="m">
            <WeeklyAveragesWidget />
          </Box>
        </Animated.View>

        {/* Top-Level Tracking */}
        <Animated.View entering={FadeInUp.duration(400).delay(190)}>
          <Box paddingHorizontal="m">
            <WaterTracker />
          </Box>
        </Animated.View>
        <Animated.View entering={FadeInUp.duration(400).delay(195)}>
          <Box paddingHorizontal="m">
            <VitaminChecklist />
          </Box>
        </Animated.View>

        {/* Segmented Filter Tabs */}
        <Animated.View
          entering={FadeInUp.duration(400).delay(200)}
          onLayout={(event) => {
            tabsYRef.current = event.nativeEvent.layout.y;
            if (pendingScrollRef.current === 'tabs') {
              tryScroll('tabs');
            }
          }}
        >
          <ScrollView
            ref={filtersRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, paddingRight: 32 }}
            style={{ marginBottom: 16 }}
          >
            <Box flexDirection="row" gap="s">
              {TABS.map((tab) => {
                const isSelected = selectedTab === tab.id;
                return (
                  <View
                    key={tab.id}
                    onLayout={(event) => {
                      filterXRef.current[tab.id] = event.nativeEvent.layout.x;
                      if (isSelected) showFilter(tab.id);
                    }}
                  >
                    <Touchable
                      onPress={() => setSelectedTab(tab.id)}
                      activeScale={0.96}
                      hitSlop={6}
                      accessibilityState={{ selected: isSelected }}
                    >
                      <Box
                        paddingVertical="s"
                        paddingHorizontal="m"
                        borderRadius="full"
                        backgroundColor={isSelected ? 'surfaceElevated' : 'warmSurfaceSoft'}
                        borderWidth={1}
                        borderColor={isSelected ? 'primary' : 'border'}
                        style={
                          isSelected
                            ? {
                                shadowColor: theme.colors.shadow,
                                shadowOpacity: 0.05,
                                shadowOffset: { width: 0, height: 2 },
                                shadowRadius: 6,
                                elevation: 2,
                              }
                            : undefined
                        }
                      >
                        <Text
                          variant="caption"
                          weight={isSelected ? 'bold' : 'medium'}
                          color={isSelected ? 'primary' : 'textSecondary'}
                        >
                          {tab.label}
                        </Text>
                      </Box>
                    </Touchable>
                  </View>
                );
              })}
            </Box>
          </ScrollView>
        </Animated.View>

        {/* Trackers List based on Active Tab */}
        <Box
          paddingHorizontal="m"
          onLayout={(event) => {
            trackersYRef.current = event.nativeEvent.layout.y;
            if (pendingScrollRef.current === 'weight') {
              tryScroll('weight');
            }
          }}
        >
          {(selectedTab === 'glucose' || (selectedTab === 'all' && prioritizeGlucose)) && (
            <Animated.View entering={FadeInUp.duration(400).delay(220)}>
              <GlucoseLogger />
            </Animated.View>
          )}

          {(selectedTab === 'bp' || (selectedTab === 'all' && prioritizeBp)) && (
            <Animated.View entering={FadeInUp.duration(400).delay(235)}>
              <BloodPressureLogger />
            </Animated.View>
          )}

          {(selectedTab === 'all' || selectedTab === 'symptoms') && (
            <Animated.View entering={FadeInUp.duration(400).delay(250)}>
              <SymptomLogger />
            </Animated.View>
          )}

          {(selectedTab === 'all' || selectedTab === 'meals') && (
            <Animated.View entering={FadeInUp.duration(400).delay(300)}>
              <MealScanner />
            </Animated.View>
          )}

          {selectedTab === 'all' && !prioritizeGlucose && (
            <Animated.View entering={FadeInUp.duration(400).delay(350)}>
              <GlucoseLogger />
            </Animated.View>
          )}

          {selectedTab === 'all' && !prioritizeBp && (
            <Animated.View entering={FadeInUp.duration(400).delay(400)}>
              <BloodPressureLogger />
            </Animated.View>
          )}

          {((selectedTab === 'all' && !isPausedLoss) || selectedTab === 'kicks') && (
            <Animated.View entering={FadeInUp.duration(400).delay(450)}>
              <KickCounter />
            </Animated.View>
          )}

          {(selectedTab === 'all' || selectedTab === 'weight') && (
            <Animated.View
              entering={FadeInUp.duration(400).delay(500)}
              onLayout={(event) => {
                weightYRef.current = event.nativeEvent.layout.y;
                if (pendingScrollRef.current === 'weight') {
                  tryScroll('weight');
                }
              }}
            >
              <WeightLogger />
            </Animated.View>
          )}
        </Box>

        <Box height={40} />
      </Box>
    </Screen>
  );
}
