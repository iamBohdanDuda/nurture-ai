import AsyncStorage from '@react-native-async-storage/async-storage';
import { useOnboardingStore } from './onboardingStore';
import { useSubscriptionStore } from './subscriptionStore';
import { STORAGE_KEYS } from '@/core/constants';

describe('onboardingStore and subscriptionStore', () => {
  beforeEach(async () => {
    useOnboardingStore.setState(useOnboardingStore.getInitialState(), true);
    useSubscriptionStore.setState(useSubscriptionStore.getInitialState(), true);
    await AsyncStorage.clear();
  });

  it('clamps sequential onboarding navigation to the first and last steps', () => {
    useOnboardingStore.getState().prevStep();
    expect(useOnboardingStore.getState().currentStep).toBe(0);
    for (let index = 0; index < 8; index += 1) useOnboardingStore.getState().nextStep();
    expect(useOnboardingStore.getState().currentStep).toBe(5);
    useOnboardingStore.getState().prevStep();
    expect(useOnboardingStore.getState().currentStep).toBe(4);
    useOnboardingStore.getState().goToStep(1);
    expect(useOnboardingStore.getState().currentStep).toBe(1);
  });

  it('merges partial health data without dropping previous answers', () => {
    const dueDate = new Date(2026, 9, 8);
    useOnboardingStore.getState().updateData({ firstName: 'Alex', dietaryPreferences: ['Vegan'] });
    useOnboardingStore.getState().updateData({ dueDate, healthConditions: ['Anemia'] });
    expect(useOnboardingStore.getState().data).toMatchObject({
      firstName: 'Alex', dietaryPreferences: ['Vegan'], dueDate,
      healthConditions: ['Anemia'], pregnancyStartDate: null,
    });
  });

  it('completes and fully resets the onboarding flow', () => {
    useOnboardingStore.getState().updateData({ firstName: 'Alex', emergencyContact: '555-0100' });
    useOnboardingStore.getState().goToStep(4);
    useOnboardingStore.getState().complete();
    expect(useOnboardingStore.getState().isComplete).toBe(true);
    useOnboardingStore.getState().reset();
    expect(useOnboardingStore.getState()).toMatchObject({
      currentStep: 0, totalSteps: 6, isComplete: false,
      data: {
        firstName: '', pregnancyStartDate: null, dueDate: null, babyCount: 1,
        dietaryPreferences: [], healthConditions: [], bloodType: '', emergencyContact: '',
      },
    });
  });

  it('keeps subscription tier and premium access synchronized in both directions', async () => {
    useSubscriptionStore.getState().setTier('premium');
    expect(useSubscriptionStore.getState()).toMatchObject({ tier: 'premium', isPremium: true });
    useSubscriptionStore.getState().setTier('free');
    expect(useSubscriptionStore.getState()).toMatchObject({ tier: 'free', isPremium: false });
    useSubscriptionStore.getState().setTier('premium');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(JSON.parse((await AsyncStorage.getItem(STORAGE_KEYS.SUBSCRIPTION))!).state).toEqual({
      tier: 'premium', isPremium: true,
    });
  });
});
