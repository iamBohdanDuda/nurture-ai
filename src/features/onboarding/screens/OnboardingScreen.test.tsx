import React from 'react';
import { Alert, Dimensions, StyleSheet } from 'react-native';
import { ThemeProvider } from '@shopify/restyle';
import { QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { OnboardingScreen } from './OnboardingScreen';
import { authService } from '@/features/auth/services/authService';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { useAuthStore } from '@/stores/authStore';
import { theme } from '@/theme';
import { type User } from '@/types/database';
import {
  createTestQueryClient,
  fireEvent,
  render,
  renderWithProviders,
  waitFor,
} from '../../../../test/testUtils';

type JsonNode = {
  type: string;
  props: Record<string, any>;
  children: Array<JsonNode | string> | null;
};

function findNodes(node: JsonNode | JsonNode[] | null, predicate: (n: JsonNode) => boolean): JsonNode[] {
  if (!node) return [];
  if (Array.isArray(node)) {
    return node.flatMap((child) => findNodes(child, predicate));
  }
  const matches = predicate(node) ? [node] : [];
  if (!node.children) return matches;
  for (const child of node.children) {
    if (typeof child !== 'string') {
      matches.push(...findNodes(child, predicate));
    }
  }
  return matches;
}

jest.mock('@/features/auth/services/authService', () => ({
  authService: { createUserProfile: jest.fn(), initUserMemory: jest.fn(), getSession: jest.fn() },
}));

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() } }));

const createUserProfile = authService.createUserProfile as jest.Mock;
const initUserMemory = authService.initUserMemory as jest.Mock;

const profile = { id: 'user-1', email: 'parent@example.com', first_name: 'Alex' } as User;

const consentMetadata = {
  accepted_terms_at: '2026-11-29T12:00:00.000Z',
  accepted_privacy_at: '2026-11-29T12:00:00.000Z',
  accepted_health_ai_consent_at: '2026-11-29T12:00:00.000Z',
  age_confirmed_at: '2026-11-29T12:00:00.000Z',
  legal_policy_version: '2026-11-01',
};

describe('OnboardingScreen', () => {
  beforeEach(() => {
    useOnboardingStore.setState(useOnboardingStore.getInitialState(), true);
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    useOnboardingStore.setState({
      currentStep: 5,
      data: {
        firstName: 'Alex',
        pregnancyStartDate: new Date(2026, 6, 5),
        dueDate: null,
        datingSource: 'lmp',
        obLockEnabled: false,
        ultrasoundDate: null,
        ultrasoundGaWeeks: 8,
        ultrasoundGaDays: 0,
        babyCount: 1,
        babyLabels: ['Baby'],
        multiplesType: null,
        dietaryPreferences: [],
        healthConditions: [],
        prePregnancyWeightKg: null,
        heightCm: null,
        glucoseUnit: 'mg/dL',
        bloodType: 'O+',
        emergencyContact: '+1 555 019 2831',
      },
    });
    useAuthStore.setState({
      session: {
        access_token: 'token',
        user: { id: 'user-1', email: 'parent@example.com', user_metadata: consentMetadata },
      } as never,
    });
    createUserProfile.mockReset();
    initUserMemory.mockReset();
    createUserProfile.mockResolvedValue(profile);
    initUserMemory.mockResolvedValue(undefined);
  });

  it('finishes after an app restart, when only the secure storage has the session', async () => {
    (authService.getSession as jest.Mock).mockResolvedValue(useAuthStore.getState().session);
    useAuthStore.setState({ session: null });
    const screen = await renderWithProviders(<OnboardingScreen />);

    await fireEvent.press(screen.getByText("Let's Go!"));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/(tabs)/home'));
    expect(createUserProfile).toHaveBeenCalledWith(expect.objectContaining({ id: 'user-1' }));
  });

  it('asks to sign in again when the session has ended', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    (authService.getSession as jest.Mock).mockResolvedValue(null);
    useAuthStore.setState({ session: null });
    const screen = await renderWithProviders(<OnboardingScreen />);

    await fireEvent.press(screen.getByText("Let's Go!"));

    await waitFor(() => expect(alert).toHaveBeenCalledWith('Please sign in again', expect.any(String), expect.any(Array)));
    expect(createUserProfile).not.toHaveBeenCalled();
  });

  it('creates the profile with the consent timestamps and opens the app', async () => {
    const screen = await renderWithProviders(<OnboardingScreen />);

    await fireEvent.press(screen.getByText("Let's Go!"));

    await waitFor(() => expect(createUserProfile).toHaveBeenCalled());
    expect(createUserProfile).toHaveBeenCalledWith({
      id: 'user-1',
      email: 'parent@example.com',
      first_name: 'Alex',
      pregnancy_start_date: '2026-07-05',
      dating_source: 'lmp',
      locked_due_date: null,
      ultrasound_date: null,
      ultrasound_ga_days: null,
      ob_lock_enabled: false,
      baby_count: 1,
      baby_labels: ['Baby'],
      multiples_type: null,
      pregnancy_status: 'active',
      size_display_mode: 'clinical',
      health_conditions: [],
      dietary_preferences: [],
      pre_pregnancy_weight_kg: null,
      height_cm: null,
      glucose_unit: 'mg/dL',
      blood_type: 'O+',
      emergency_contact: '+1 555 019 2831',
      accepted_terms_at: consentMetadata.accepted_terms_at,
      accepted_privacy_at: consentMetadata.accepted_privacy_at,
      accepted_health_ai_consent_at: consentMetadata.accepted_health_ai_consent_at,
      age_confirmed_at: consentMetadata.age_confirmed_at,
      legal_policy_version: consentMetadata.legal_policy_version,
    });
    expect(initUserMemory).toHaveBeenCalledWith('user-1', 'No history yet.');
    expect(useAuthStore.getState().user).toEqual(profile);
    expect(useAuthStore.getState().hasCompletedOnboarding).toBe(true);
    expect(router.replace).toHaveBeenCalledWith('/(tabs)/home');
  });

  it('reads a decimal comma, and does not finish with a measurement it cannot read', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const screen = await renderWithProviders(<OnboardingScreen />);
    const [weight, height] = screen.getAllByPlaceholderText('Optional');

    await fireEvent.changeText(weight, '655');
    await fireEvent.press(screen.getByText("Let's Go!"));
    expect(alert).toHaveBeenCalledWith('Check your measurements', expect.any(String));
    expect(createUserProfile).not.toHaveBeenCalled();

    await fireEvent.changeText(weight, '65,5');
    await fireEvent.changeText(height, '168');
    await fireEvent.press(screen.getByText("Let's Go!"));
    await waitFor(() =>
      expect(createUserProfile).toHaveBeenCalledWith(
        expect.objectContaining({ pre_pregnancy_weight_kg: 65.5, height_cm: 168 })
      )
    );
  });

  it('saves OB-Lock ultrasound dating fields when completing onboarding', async () => {
    useOnboardingStore.setState({
      data: {
        firstName: 'Alex',
        pregnancyStartDate: null,
        dueDate: null,
        datingSource: 'ultrasound',
        obLockEnabled: true,
        ultrasoundDate: new Date(2026, 2, 1, 12, 0, 0),
        ultrasoundGaWeeks: 12,
        ultrasoundGaDays: 2,
        babyCount: 2,
        babyLabels: ['Baby A', 'Baby B'],
        multiplesType: 'mcda',
        dietaryPreferences: ['Vegetarian'],
        healthConditions: ['Gestational diabetes'],
        prePregnancyWeightKg: 65,
        heightCm: 168,
        glucoseUnit: 'mg/dL',
        bloodType: '',
        emergencyContact: '',
      },
    });
    const screen = await renderWithProviders(<OnboardingScreen />);
    await fireEvent.press(screen.getByText("Let's Go!"));

    await waitFor(() => expect(createUserProfile).toHaveBeenCalled());
    expect(createUserProfile.mock.calls[0][0]).toMatchObject({
      pregnancy_start_date: '2025-12-05',
      dating_source: 'ultrasound',
      locked_due_date: '2026-09-11',
      ultrasound_date: '2026-03-01',
      ultrasound_ga_days: 86,
      ob_lock_enabled: true,
    });
  });

  it('finishes onboarding when the optional health card step is skipped', async () => {
    useOnboardingStore.setState({
      data: {
        firstName: 'Alex',
        pregnancyStartDate: new Date(2026, 6, 5),
        dueDate: null,
        datingSource: 'lmp',
        obLockEnabled: false,
        ultrasoundDate: null,
        ultrasoundGaWeeks: 8,
        ultrasoundGaDays: 0,
        babyCount: 1,
        babyLabels: ['Baby'],
        multiplesType: null,
        dietaryPreferences: [],
        healthConditions: [],
        prePregnancyWeightKg: null,
        heightCm: null,
        glucoseUnit: 'mg/dL',
        bloodType: '',
        emergencyContact: '',
      },
    });
    const screen = await renderWithProviders(<OnboardingScreen />);

    await fireEvent.press(screen.getByText('Skip this step'));

    await waitFor(() => expect(createUserProfile).toHaveBeenCalled());
    expect(createUserProfile.mock.calls[0][0]).toMatchObject({
      blood_type: null,
      emergency_contact: null,
    });
    expect(useAuthStore.getState().hasCompletedOnboarding).toBe(true);
    expect(router.replace).toHaveBeenCalledWith('/(tabs)/home');

    // The pager must not swallow the tap while a step's text input has the keyboard up.
    const tree = screen.toJSON() as JsonNode | JsonNode[] | null;
    const pager = findNodes(tree, (n) => n.props?.horizontal === true)[0];
    expect(pager?.props.keyboardShouldPersistTaps).toBe('handled');
  });

  it('leaves the consent fields empty when the session has no consent metadata', async () => {
    useAuthStore.setState({
      session: { access_token: 'token', user: { id: 'user-1', email: 'parent@example.com', user_metadata: {} } } as never,
    });
    const screen = await renderWithProviders(<OnboardingScreen />);

    await fireEvent.press(screen.getByText("Let's Go!"));

    await waitFor(() => expect(createUserProfile).toHaveBeenCalled());
    expect(createUserProfile.mock.calls[0][0]).toMatchObject({
      accepted_terms_at: null,
      accepted_privacy_at: null,
      accepted_health_ai_consent_at: null,
      age_confirmed_at: null,
      legal_policy_version: null,
    });
  });

  it('explains the failure and keeps the user in onboarding when the profile cannot be saved', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    createUserProfile.mockRejectedValue(new Error('offline'));
    const screen = await renderWithProviders(<OnboardingScreen />);

    await fireEvent.press(screen.getByText("Let's Go!"));

    await waitFor(() => expect(alert).toHaveBeenCalledWith('Could not finish setup', 'offline'));
    expect(useAuthStore.getState().hasCompletedOnboarding).toBe(false);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('keeps content and navigation buttons clear of horizontal safe area insets (e.g. side panel)', async () => {
    useOnboardingStore.setState({
      currentStep: 1,
      data: {
        firstName: 'Alex',
        pregnancyStartDate: new Date(2026, 10, 6),
        dueDate: null,
        datingSource: 'lmp',
        obLockEnabled: false,
        ultrasoundDate: null,
        ultrasoundGaWeeks: 8,
        ultrasoundGaDays: 0,
        babyCount: 1,
        babyLabels: ['Baby'],
        multiplesType: null,
        dietaryPreferences: [],
        healthConditions: [],
        prePregnancyWeightKg: null,
        heightCm: null,
        glucoseUnit: 'mg/dL',
        bloodType: '',
        emergencyContact: '',
      },
    });

    const queryClient = createTestQueryClient();
    const screen = await render(
      <ThemeProvider theme={theme}>
        <QueryClientProvider client={queryClient}>
          <SafeAreaProvider
            initialMetrics={{
              frame: { x: 0, y: 0, width: 390, height: 844 },
              insets: { top: 0, right: 64, bottom: 20, left: 12 },
            }}
          >
            <OnboardingScreen />
          </SafeAreaProvider>
        </QueryClientProvider>
      </ThemeProvider>
    );

    const tree = screen.toJSON() as JsonNode | JsonNode[] | null;

    // Screen root reserves horizontal safe area insets so neither step pages nor buttons overlap a side panel.
    const safePaddedContainers = findNodes(tree, (n) => {
      const style = StyleSheet.flatten(n.props?.style);
      return style?.paddingLeft === 12 && style?.paddingRight === 64;
    });
    expect(safePaddedContainers.length).toBeGreaterThan(0);

    // Step pages size themselves to the safe width (windowWidth - insets.left - insets.right) instead of full window width.
    const expectedFallbackWidth = Dimensions.get('window').width - 12 - 64;
    const stepPages = findNodes(tree, (n) => {
      const style = StyleSheet.flatten(n.props?.style);
      return n.type === 'RCTScrollView' && style?.width === expectedFallbackWidth;
    });
    expect(stepPages.length).toBeGreaterThan(0);

    // Measured onLayout width updates the step page width dynamically.
    await fireEvent(screen.getByTestId('onboarding-pages-container'), 'layout', {
      nativeEvent: { layout: { width: 300, height: 600 } },
    });
    const updatedTree = screen.toJSON() as JsonNode | JsonNode[] | null;
    const resizedStepPages = findNodes(updatedTree, (n) => {
      const style = StyleSheet.flatten(n.props?.style);
      return n.type === 'RCTScrollView' && style?.width === 300;
    });
    expect(resizedStepPages.length).toBeGreaterThan(0);
  });

  it('uses equal flex: 1 wrappers for Back and Continue after advancing from step 0 to step 1', async () => {
    useOnboardingStore.setState({
      currentStep: 0,
      data: {
        firstName: 'Alex',
        pregnancyStartDate: new Date(2026, 10, 6),
        dueDate: null,
        datingSource: 'lmp',
        obLockEnabled: false,
        ultrasoundDate: null,
        ultrasoundGaWeeks: 8,
        ultrasoundGaDays: 0,
        babyCount: 1,
        babyLabels: ['Baby'],
        multiplesType: null,
        dietaryPreferences: [],
        healthConditions: [],
        prePregnancyWeightKg: null,
        heightCm: null,
        glucoseUnit: 'mg/dL',
        bloodType: '',
        emergencyContact: '',
      },
    });

    const screen = await renderWithProviders(<OnboardingScreen />);
    expect(screen.queryByText('Back')).toBeNull();

    await fireEvent.press(screen.getByText('Continue'));

    expect(useOnboardingStore.getState().currentStep).toBe(1);
    expect(screen.getByText('Back')).toBeTruthy();
    expect(screen.getByText('Continue')).toBeTruthy();

    const tree = screen.toJSON() as JsonNode | JsonNode[] | null;
    const navButtonRows = findNodes(
      tree,
      (n) =>
        StyleSheet.flatten(n.props?.style)?.flexDirection === 'row' &&
        findNodes(n, (c) => c.children?.includes('Back') ?? false).length > 0 &&
        findNodes(n, (c) => c.children?.includes('Continue') ?? false).length > 0
    );
    expect(navButtonRows).toHaveLength(1);
    const rowChildren = (navButtonRows[0].children ?? []).filter(
      (c): c is JsonNode => typeof c !== 'string'
    );
    expect(rowChildren).toHaveLength(2);
    for (const wrapper of rowChildren) {
      const wrapperStyle = StyleSheet.flatten(wrapper.props?.style);
      expect(wrapperStyle?.flex).toBe(1);
      expect(wrapperStyle?.width).toBeUndefined();
    }
  });
});
