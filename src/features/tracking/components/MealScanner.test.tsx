import React from 'react';
import { Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { MealScanner } from './MealScanner';
import { trackingService } from '../services/trackingService';
import { useAuthStore } from '@/stores/authStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { act, fireEvent, renderWithProviders, waitFor } from '../../../../test/testUtils';

jest.mock('../services/trackingService', () => ({
  trackingService: {
    extractMealNutrition: jest.fn(),
    logMeal: jest.fn(),
    getWeeklyScans: jest.fn(),
    deleteMeal: jest.fn(),
  },
}));

jest.mock('expo-camera', () => ({
  CameraView: jest.fn(() => null),
  useCameraPermissions: () => [{ granted: true }, jest.fn()],
}));

jest.mock('expo-image-picker', () => ({
  MediaTypeOptions: { Images: 'Images' },
  launchImageLibraryAsync: jest.fn(),
}));

const extractMealNutrition = trackingService.extractMealNutrition as jest.Mock;
const logMeal = trackingService.logMeal as jest.Mock;
const getWeeklyScans = trackingService.getWeeklyScans as jest.Mock;
const deleteMeal = trackingService.deleteMeal as jest.Mock;
const launchImageLibraryAsync = ImagePicker.launchImageLibraryAsync as jest.Mock;

const meal = {
  is_food: true,
  meal_name: 'Smoked salmon salad',
  calories: 420,
  description: 'Salad with smoked salmon',
  macros: { protein: 30, carbs: 12, fat: 25 },
  is_pregnancy_safe: false,
  safety_analysis: 'Smoked fish may contain listeria.',
};

const mealLog = {
  id: 'meal-1', user_id: 'user-1', meal_name: meal.meal_name, description: meal.description,
  calories: 420, protein_g: 30, carbs_g: 12, fat_g: 25, is_pregnancy_safe: false,
  safety_analysis: meal.safety_analysis, photo_url: null, logged_at: '2026-11-29T12:00:00.000Z',
};

describe('MealScanner', () => {
  beforeEach(() => {
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    useTrackingStore.setState(useTrackingStore.getInitialState(), true);
    useSubscriptionStore.setState(useSubscriptionStore.getInitialState(), true);
    useAuthStore.setState({ user: { id: 'user-1' } as never });
    extractMealNutrition.mockReset();
    logMeal.mockReset();
    getWeeklyScans.mockReset();
    deleteMeal.mockReset();
    launchImageLibraryAsync.mockReset();
    extractMealNutrition.mockResolvedValue(meal);
    logMeal.mockResolvedValue(mealLog);
    getWeeklyScans.mockResolvedValue(0);
    deleteMeal.mockResolvedValue(undefined);
    launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [{ base64: 'base64-image' }] });
  });

  it('analyzes the chosen photo, logs the meal and warns about an unsafe meal', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const screen = await renderWithProviders(<MealScanner />);

    await fireEvent.press(screen.getByRole('button', { name: 'Choose meal photo' }));

    await waitFor(() => expect(extractMealNutrition).toHaveBeenCalledWith('base64-image'));
    expect(logMeal).toHaveBeenCalledWith(
      'user-1', meal.meal_name, meal.description, meal.calories, meal.macros, false, meal.safety_analysis
    );
    expect(useTrackingStore.getState().mealLogs).toEqual([mealLog]);
    expect(useTrackingStore.getState().todayCalories).toBe(420);
    expect(alert).toHaveBeenCalledWith('Pregnancy safety concern', meal.safety_analysis);
  });

  it('offers the upgrade when the weekly free scans are used up', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    extractMealNutrition.mockRejectedValue(new Error('free_limit_reached'));
    const screen = await renderWithProviders(<MealScanner />);

    await fireEvent.press(screen.getByRole('button', { name: 'Choose meal photo' }));

    await waitFor(() => expect(alert).toHaveBeenCalledWith('Free scans used', expect.any(String), expect.any(Array)));
    expect(logMeal).not.toHaveBeenCalled();
    expect(useTrackingStore.getState().mealLogs).toHaveLength(0);
  });

  it('does not log anything when the picker is cancelled', async () => {
    launchImageLibraryAsync.mockResolvedValue({ canceled: true, assets: [] });
    const screen = await renderWithProviders(<MealScanner />);

    await fireEvent.press(screen.getByRole('button', { name: 'Choose meal photo' }));

    expect(extractMealNutrition).not.toHaveBeenCalled();
    expect(logMeal).not.toHaveBeenCalled();
  });

  it('shows the free weekly scan counter and decrements it after a scan', async () => {
    getWeeklyScans.mockResolvedValue(2);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const screen = await renderWithProviders(<MealScanner />);

    expect(await screen.findByText('3/5 free scans left this week')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Choose meal photo' }));

    await waitFor(() => expect(extractMealNutrition).toHaveBeenCalled());
    expect(await screen.findByText('2/5 free scans left this week')).toBeTruthy();
    expect(alert).toHaveBeenCalledWith('Pregnancy safety concern', meal.safety_analysis);
  });

  it('deletes a logged meal after confirmation', async () => {
    useTrackingStore.setState({
      mealLogs: [{ ...mealLog, logged_at: new Date().toISOString() }],
      todayCalories: 420,
    });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const screen = await renderWithProviders(<MealScanner />);

    await fireEvent.press(screen.getByRole('button', { name: 'Delete Smoked salmon salad' }));
    const buttons = alert.mock.calls.find((call) => call[0] === 'Delete Meal')?.[2] as
      | Array<{ text: string; onPress?: () => void }>
      | undefined;
    const confirm = buttons?.find((button) => button.text === 'Delete');
    await act(async () => {
      confirm?.onPress?.();
    });

    await waitFor(() => expect(deleteMeal).toHaveBeenCalledWith('user-1', 'meal-1'));
    expect(useTrackingStore.getState().mealLogs).toHaveLength(0);
    expect(useTrackingStore.getState().todayCalories).toBe(0);
  });

  it('hides the free scan counter for premium users', async () => {
    useSubscriptionStore.setState({ tier: 'premium', isPremium: true });
    const screen = await renderWithProviders(<MealScanner />);

    expect(screen.queryByText(/free scans left this week/)).toBeNull();
    expect(getWeeklyScans).not.toHaveBeenCalled();
  });
});
