import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View, ScrollView, Alert, Platform } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Purchases, { type PurchasesOffering } from 'react-native-purchases';
import { LinearGradient } from 'expo-linear-gradient';
import { BellIcon, CameraIcon, ChatCircleDotsIcon, LockIcon, ShieldCheckIcon, SparkleIcon, type Icon } from 'phosphor-react-native';
import { useTheme } from '@shopify/restyle';
import { CloseButton } from '@/components/layout/CloseButton';
import { Touchable } from '@/components/primitives/Touchable';
import { Box, Text } from '@/theme/restyleComponents';
import { Button } from '@/components/ui/Button';
import { FREE_MESSAGE_LIMIT, FREE_PHOTO_LIMIT } from '@/core/constants';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import appTheme, { type Theme, GRADIENTS } from '@/theme/theme';

interface FeatureItem {
  icon: Icon;
  title: string;
  subtitle: string;
}

// Only what the server really limits on the free plan. Tracking, reminders and the calendar are free for everyone.
const PRO_FEATURES: FeatureItem[] = [
  {
    icon: ChatCircleDotsIcon,
    title: 'Unlimited AI Wellness Chat',
    subtitle: `The free plan includes ${FREE_MESSAGE_LIMIT} messages a week`,
  },
  {
    icon: CameraIcon,
    title: 'Unlimited Meal Scans',
    subtitle: `The free plan includes ${FREE_PHOTO_LIMIT} photo scans a week`,
  },
  {
    icon: SparkleIcon,
    title: 'Weekly AI Habit Review',
    subtitle: 'Up to 3 suggestions a week, based on your own trends',
  },
  {
    icon: BellIcon,
    title: 'Reminder Suggestions in Chat',
    subtitle: 'Ask the AI to propose a reminder, then approve it yourself',
  },
];

export default function PaywallScreen() {
  const theme = useTheme<Theme>();
  const insets = useSafeAreaInsets();
  const setTier = useSubscriptionStore((s) => s.setTier);

  const [chosenPlan, setSelectedPlan] = useState<'annual' | 'monthly'>('annual');
  const [offering, setOffering] = useState<PurchasesOffering | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [busy, setBusy] = useState<'subscribe' | 'restore' | null>(null);

  const loadOffering = useCallback(async () => {
    setIsLoading(true);
    try {
      setOffering((await Purchases.getOfferings()).current);
    } catch (err) {
      console.warn('[Paywall] could not load plans', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOffering();
  }, [loadOffering]);

  // Prices and the trial come only from the store.
  const annual = offering?.annual?.product;
  const monthly = offering?.monthly?.product;
  const selectedPlan = chosenPlan === 'annual' && !annual && monthly ? 'monthly' : chosenPlan;
  const selected = selectedPlan === 'annual' ? annual : monthly;
  const savePercent = annual && monthly ? Math.round((1 - annual.price / (monthly.price * 12)) * 100) : 0;
  const intro = annual?.introPrice;
  const trial =
    intro?.price === 0
      ? `${intro.periodNumberOfUnits} ${intro.periodUnit.toLowerCase()}${intro.periodNumberOfUnits === 1 ? '' : 's'}`
      : null;

  const handleDismiss = () => {
    router.back();
  };

  // Tier only ever comes from RevenueCat's active entitlements, never from a button press.
  const syncTier = async () => {
    const info = await Purchases.getCustomerInfo();
    const isPro = Object.keys(info.entitlements.active).length > 0;
    setTier(isPro ? 'premium' : 'free');
    return isPro;
  };

  const handleSubscribe = async () => {
    setBusy('subscribe');
    try {
      // ponytail: dev-only shortcut to preview Pro UI when RevenueCat isn't configured
      if (__DEV__ && !(await Purchases.isConfigured())) {
        setTier('premium');
        return handleDismiss();
      }
      const pkg = selectedPlan === 'annual' ? offering?.annual : offering?.monthly;
      if (!pkg) throw new Error('This plan is not available right now.');
      await Purchases.purchasePackage(pkg);
      // Paid from here on, so nothing below may say that the purchase failed.
      if (await syncTier().catch(() => false)) return handleDismiss();
      Alert.alert(
        'Payment received',
        'Pro is not active on this phone yet. Wait a minute, then tap Restore Purchases. You will not be charged again.'
      );
    } catch (err: any) {
      if (err?.code === Purchases.PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR) {
        Alert.alert('Payment pending', 'Pro will switch on once the store approves the payment.');
      } else if (!err?.userCancelled) {
        Alert.alert('Purchase failed', err?.message ?? 'Please try again later.');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleRestore = async () => {
    setBusy('restore');
    try {
      await Purchases.restorePurchases();
      if (await syncTier()) return handleDismiss();
      Alert.alert('No subscription found', 'There is no active Nurture Pro subscription for this account.');
    } catch (err: any) {
      Alert.alert('Restore failed', err?.message ?? 'Please try again later.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={styles.container}>
      {/* Background Gradient */}
      <LinearGradient
        colors={GRADIENTS.headerSubtle}
        style={StyleSheet.absoluteFill}
      />

      {/* Floating Top Dismiss Button */}
      <Box
        position="absolute"
        right={20}
        zIndex={20}
        style={{ top: Math.max(insets.top + 8, 20) }}
      >
        <CloseButton onPress={handleDismiss} accessibilityLabel="Close subscription paywall" />
      </Box>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: Math.max(insets.top + 16, 32),
          paddingBottom: Math.max(insets.bottom + 24, 40),
          paddingHorizontal: 20,
        }}
      >
        {/* Brand & Badge Header */}
        <Box alignItems="center" marginTop="m" marginBottom="l">
          <LinearGradient
            colors={GRADIENTS.primary}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.logoBadge}
          >
            <SparkleIcon size={24} color={theme.colors.textInverse} weight="fill" />
          </LinearGradient>

          <Box
            backgroundColor="primaryLight"
            borderRadius="full"
            paddingHorizontal="m"
            paddingVertical="xs"
            marginTop="m"
            marginBottom="s"
          >
            <Text
              variant="overline"
              color="primaryDark"
              weight="bold"
            >
              NURTURE+ WELLNESS PASS
            </Text>
          </Box>

          <Text
            variant="h1"
            textAlign="center"
            color="textPrimary"
          >
            More Help from Your AI Companion
          </Text>

          <Text
            variant="body"
            textAlign="center"
            color="textSecondary"
            marginTop="xs"
            style={{ maxWidth: 300 }}
          >
            Tracking stays free. Pro lifts the weekly AI limits and adds a habit review.
          </Text>
        </Box>

        {/* Feature Highlights Grid */}
        <Box
          backgroundColor="surfaceElevated"
          borderRadius="2xl"
          padding="m"
          borderWidth={1}
          borderColor="border"
          marginBottom="l"
          style={styles.featureCard}
        >
          {PRO_FEATURES.map((feat, idx) => {
            const isLast = idx === PRO_FEATURES.length - 1;
            return (
              <Box key={feat.title}>
                <Box flexDirection="row" alignItems="flex-start" paddingVertical="s">
                  <Box
                    width={38}
                    height={38}
                    borderRadius="full"
                    backgroundColor="warmSurfaceSoft"
                    borderWidth={1}
                    borderColor="border"
                    alignItems="center"
                    justifyContent="center"
                    marginRight="m"
                  >
                    <feat.icon size={20} color={theme.colors.primary} weight="fill" />
                  </Box>
                  <Box flex={1}>
                    <Text variant="body" weight="bold" color="textPrimary">
                      {feat.title}
                    </Text>
                    <Text
                      variant="caption"
                      color="textSecondary"
                      marginTop="xs"
                    >
                      {feat.subtitle}
                    </Text>
                  </Box>
                </Box>
                {!isLast && <Box height={1} backgroundColor="border" my="xs" />}
              </Box>
            );
          })}
        </Box>

        {/* Plan Selection Cards */}
        <Box gap="s" marginBottom="l">
          {annual && (
            <Touchable
              onPress={() => setSelectedPlan('annual')}
              accessibilityRole="radio"
              accessibilityState={{ checked: selectedPlan === 'annual' }}
            >
              <Box
                backgroundColor="surfaceElevated"
                borderRadius="xl"
                padding="m"
                borderWidth={selectedPlan === 'annual' ? 2 : 1}
                borderColor={selectedPlan === 'annual' ? 'primary' : 'border'}
                style={[
                  styles.planCard,
                  selectedPlan === 'annual' && styles.selectedPlanCard,
                ]}
              >
                <Box flexDirection="row" justifyContent="space-between" alignItems="center">
                  <Box flexDirection="row" alignItems="center" flex={1}>
                    <Box
                      width={20}
                      height={20}
                      borderRadius="full"
                      borderWidth={selectedPlan === 'annual' ? 6 : 2}
                      borderColor={selectedPlan === 'annual' ? 'primary' : 'border'}
                      backgroundColor="white"
                      marginRight="m"
                    />
                    <Box>
                      <Box flexDirection="row" alignItems="center" gap="xs">
                        <Text variant="body" weight="bold" color="textPrimary">
                          Annual Access
                        </Text>
                        {savePercent > 0 && (
                          <Box
                            backgroundColor="warmSurfaceSoft"
                            borderRadius="full"
                            paddingHorizontal="s"
                            paddingVertical="xs"
                          >
                            <Text
                              variant="micro"
                              color="success"
                              weight="bold"
                            >
                              SAVE {savePercent}%
                            </Text>
                          </Box>
                        )}
                      </Box>
                      <Text variant="caption" color="textMuted" marginTop="xs">
                        {annual.pricePerMonthString ? `${annual.pricePerMonthString} / month · ` : ''}Billed {annual.priceString} annually
                      </Text>
                    </Box>
                  </Box>

                  <Box alignItems="flex-end">
                    <Text variant="body" weight="bold" color="primaryDark">
                      {trial ? `${trial} free` : annual.priceString}
                    </Text>
                    <Text variant="caption" color="textMuted">
                      {trial ? `Then ${annual.priceString}/yr` : 'per year'}
                    </Text>
                  </Box>
                </Box>
              </Box>
            </Touchable>
          )}

          {monthly && (
            <Touchable
              onPress={() => setSelectedPlan('monthly')}
              accessibilityRole="radio"
              accessibilityState={{ checked: selectedPlan === 'monthly' }}
            >
              <Box
                backgroundColor="surfaceElevated"
                borderRadius="xl"
                padding="m"
                borderWidth={selectedPlan === 'monthly' ? 2 : 1}
                borderColor={selectedPlan === 'monthly' ? 'primary' : 'border'}
                style={[
                  styles.planCard,
                  selectedPlan === 'monthly' && styles.selectedPlanCard,
                ]}
              >
                <Box flexDirection="row" justifyContent="space-between" alignItems="center">
                  <Box flexDirection="row" alignItems="center" flex={1}>
                    <Box
                      width={20}
                      height={20}
                      borderRadius="full"
                      borderWidth={selectedPlan === 'monthly' ? 6 : 2}
                      borderColor={selectedPlan === 'monthly' ? 'primary' : 'border'}
                      backgroundColor="white"
                      marginRight="m"
                    />
                    <Box>
                      <Text variant="body" weight="bold" color="textPrimary">
                        Monthly Access
                      </Text>
                      <Text variant="caption" color="textMuted" marginTop="xs">
                        Flexible monthly renewal
                      </Text>
                    </Box>
                  </Box>

                  <Box alignItems="flex-end">
                    <Text variant="body" weight="bold" color="textPrimary">
                      {monthly.priceString}
                    </Text>
                    <Text variant="caption" color="textMuted">
                      per month
                    </Text>
                  </Box>
                </Box>
              </Box>
            </Touchable>
          )}

          {!annual && !monthly && !isLoading && (
            <Box alignItems="center" padding="m">
              <Text variant="bodySmall" color="textSecondary" textAlign="center" marginBottom="m">
                Plans could not be loaded from the store. Check your connection and try again.
              </Text>
              <Button title="Try Again" onPress={loadOffering} variant="outline" size="sm" />
            </Box>
          )}
        </Box>

        {/* Action Button */}
        <Box gap="s" marginBottom="m">
          <Button
            title={
              isLoading
                ? 'Loading Plans...'
                : !selected
                  ? __DEV__ ? 'Preview Pro (development only)' : 'Subscription Unavailable'
                  : selectedPlan === 'annual' && trial
                    ? `Start ${trial} Free Trial`
                    : `Subscribe for ${selected.priceString}/${selectedPlan === 'annual' ? 'year' : 'month'}`
            }
            onPress={handleSubscribe}
            loading={busy === 'subscribe'}
            disabled={busy !== null || isLoading || (!selected && !__DEV__)}
            variant="primary"
            size="lg"
          />

          {selected && (
            <Text
              variant="micro"
              weight="regular"
              textAlign="center"
              color="textMuted"
            >
              {selectedPlan === 'annual' && trial
                ? `After your ${trial} free trial, your subscription automatically renews at ${selected.priceString}/year unless cancelled at least 24 hours before the end of the current period.`
                : `Subscription automatically renews at ${selected.priceString}/${selectedPlan === 'annual' ? 'year' : 'month'} unless cancelled at least 24 hours before the end of the current period.`}{' '}
              {Platform.OS === 'ios'
                ? 'Manage or cancel anytime in your Apple ID App Store Account Settings.'
                : 'Manage or cancel anytime in Google Play Subscriptions.'}
            </Text>
          )}
        </Box>

        {/* Trust Badges */}
        <Box
          flexDirection="row"
          justifyContent="center"
          alignItems="center"
          gap="l"
          paddingVertical="m"
        >
          <Box flexDirection="row" alignItems="center">
            <ShieldCheckIcon size={16} color={theme.colors.success} weight="fill" style={{ marginRight: 6 }} />
            <Text variant="micro" color="textSecondary" weight="semibold">
              Informational Guide
            </Text>
          </Box>
          <Box flexDirection="row" alignItems="center">
            <LockIcon size={14} color={theme.colors.success} weight="fill" style={{ marginRight: 6 }} />
            <Text variant="micro" color="textSecondary" weight="semibold">
              Private & Encrypted
            </Text>
          </Box>
        </Box>

        {/* Footer Links */}
        <Box
          flexDirection="row"
          justifyContent="center"
          alignItems="center"
          gap="m"
          marginTop="s"
        >
          <Touchable onPress={handleRestore} disabled={busy !== null} accessibilityRole="button">
            <Text variant="micro" weight="regular" color="textMuted" style={{ textDecorationLine: 'underline' }}>
              {busy === 'restore' ? 'Restoring...' : 'Restore Purchases'}
            </Text>
          </Touchable>
          <Text variant="micro" color="textMuted">•</Text>
          <Touchable onPress={() => router.push('/(modals)/legal?doc=terms')}>
            <Text variant="micro" weight="regular" color="textMuted" style={{ textDecorationLine: 'underline' }}>
              Terms of Service
            </Text>
          </Touchable>
          <Text variant="micro" color="textMuted">•</Text>
          <Touchable onPress={() => router.push('/(modals)/legal?doc=privacy')}>
            <Text variant="micro" weight="regular" color="textMuted" style={{ textDecorationLine: 'underline' }}>
              Privacy Policy
            </Text>
          </Touchable>
        </Box>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: appTheme.colors.mainBackground,
  },
  logoBadge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: appTheme.colors.shadow,
    shadowOpacity: 0.25,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 4,
  },
  featureCard: {
    shadowColor: appTheme.colors.shadow,
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 10,
    elevation: 2,
  },
  planCard: {
    shadowColor: appTheme.colors.shadow,
    shadowOpacity: 0.03,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
    elevation: 1,
  },
  selectedPlanCard: {
    shadowColor: appTheme.colors.shadow,
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 3,
  },
});
