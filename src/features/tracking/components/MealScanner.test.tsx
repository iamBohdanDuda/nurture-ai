import React from 'react';
import { Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { MealScanner } from './MealScanner';
import { trackingService } from '../services/trackingService';
import { chatService } from '@/features/chat/services/chatService';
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

jest.mock('@/features/chat/services/chatService', () => ({ chatService: { reportAiResponse: jest.fn() } }));
jest.mock('@/features/notifications/services/notificationScheduler', () => ({ schedulePostMealGlucoseTimer: jest.fn() }));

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

  describe('adding a meal by hand', () => {
    const manualLog = {
      ...mealLog, id: 'meal-2', meal_name: 'Porridge', description: null, calories: 351,
      protein_g: 12.5, carbs_g: null, fat_g: null, is_pregnancy_safe: true, safety_analysis: null,
    };

    async function openForm() {
      const screen = await renderWithProviders(<MealScanner />);
      await fireEvent.press(screen.getByRole('button', { name: 'Add Without a Photo' }));
      return screen;
    }

    it('saves it without a scan and never calls it safe', async () => {
      logMeal.mockResolvedValue(manualLog);
      const screen = await openForm();
      await fireEvent.changeText(screen.getByLabelText('Meal'), '  Porridge ');
      await fireEvent.changeText(screen.getByLabelText('Calories (kcal)'), '350,6');
      await fireEvent.changeText(screen.getByLabelText('Protein (g)'), '12,5');
      await fireEvent.press(screen.getByRole('button', { name: 'Save Meal' }));

      // No verdict and no analysis are passed: that is what marks the meal as not checked
      await waitFor(() => expect(logMeal).toHaveBeenCalledWith('user-1', 'Porridge', null, 351, { protein: 12.5 }));
      expect(await screen.findByText('Added manually • Safety not checked')).toBeTruthy();
      expect(screen.queryByText(/AI estimate • Verify/)).toBeNull();
      expect(screen.queryByRole('button', { name: 'Save Meal' })).toBeNull();
      expect(useTrackingStore.getState().todayCalories).toBe(351);
      expect(extractMealNutrition).not.toHaveBeenCalled();

      await fireEvent.press(screen.getByText('See All'));
      expect(screen.getByText('Protein: 12.5g')).toBeTruthy();
      expect(screen.queryByText(/Carbs:/)).toBeNull();
    });

    it('explains what is wrong instead of saving a guess', async () => {
      const screen = await openForm();
      await fireEvent.changeText(screen.getByLabelText('Calories (kcal)'), '50000');
      await fireEvent.changeText(screen.getByLabelText('Fat (g)'), 'abc');
      await fireEvent.press(screen.getByRole('button', { name: 'Save Meal' }));

      expect(screen.getByText('Enter a name')).toBeTruthy();
      expect(screen.getByText('Enter a number from 0 to 5000')).toBeTruthy();
      expect(screen.getByText('0 to 500')).toBeTruthy();
      expect(logMeal).not.toHaveBeenCalled();
    });

    it('keeps the form when saving fails', async () => {
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
      logMeal.mockRejectedValue(new Error('offline'));
      const screen = await openForm();
      await fireEvent.changeText(screen.getByLabelText('Meal'), 'Porridge');
      await fireEvent.changeText(screen.getByLabelText('Calories (kcal)'), '350');
      await fireEvent.press(screen.getByRole('button', { name: 'Save Meal' }));

      await waitFor(() => expect(alert).toHaveBeenCalledWith('Not saved', expect.any(String)));
      expect(screen.getByLabelText('Meal').props.value).toBe('Porridge');
      expect(useTrackingStore.getState().mealLogs).toHaveLength(0);
    });

    it('offers the glucose timer with gestational diabetes, like a scanned meal', async () => {
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
      useAuthStore.setState({ user: { id: 'user-1', health_conditions: ['Gestational Diabetes'] } as never });
      logMeal.mockResolvedValue(manualLog);
      const screen = await openForm();
      await fireEvent.changeText(screen.getByLabelText('Meal'), 'Porridge');
      await fireEvent.changeText(screen.getByLabelText('Calories (kcal)'), '351');
      await fireEvent.press(screen.getByRole('button', { name: 'Save Meal' }));

      await waitFor(() =>
        expect(alert).toHaveBeenCalledWith('Start post-meal glucose timer?', expect.any(String), expect.any(Array))
      );
    });
  });

  it('stores a reported scan before thanking the user', async () => {
    const report = (chatService.reportAiResponse as jest.Mock).mockResolvedValue(undefined);
    useTrackingStore.setState({ mealLogs: [mealLog] });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    alert.mockClear();
    const screen = await renderWithProviders(<MealScanner />);

    await fireEvent.press(screen.getByRole('button', { name: 'Report the scan of Smoked salmon salad' }));
    const buttons = alert.mock.calls[0][2] as Array<{ text: string; onPress?: () => unknown }>;
    await act(async () => { await buttons.find((button) => button.text === 'Report')?.onPress?.(); });

    expect(report).toHaveBeenCalledWith('user-1', null, expect.stringContaining('Smoked fish may contain listeria.'));
    expect(alert).toHaveBeenLastCalledWith('Report saved', expect.any(String));
  });
});
