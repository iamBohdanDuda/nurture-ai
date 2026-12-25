import React from 'react';
import { Alert } from 'react-native';
import { router } from 'expo-router';
import { HomeScreen } from './HomeScreen';
import { authService } from '@/features/auth/services/authService';
import { trackingService } from '@/features/tracking/services/trackingService';
import { reminderService } from '@/features/notifications/services/reminderService';
import { useAuthStore } from '@/stores/authStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { fireEvent, renderWithProviders, waitFor } from '../../../../test/testUtils';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
}));

jest.mock('@/features/auth/services/authService', () => ({
  authService: { updateUserProfile: jest.fn() },
}));

jest.mock('@/features/tracking/services/trackingService', () => ({
  trackingService: { logWater: jest.fn(), logVitamin: jest.fn() },
}));

jest.mock('@/features/notifications/services/reminderService', () => ({
  reminderService: { afterWaterLogged: jest.fn(), afterVitaminLogged: jest.fn() },
}));

const logWater = trackingService.logWater as jest.Mock;
const logVitamin = trackingService.logVitamin as jest.Mock;
const afterWaterLogged = reminderService.afterWaterLogged as jest.Mock;
const afterVitaminLogged = reminderService.afterVitaminLogged as jest.Mock;

describe('HomeScreen vitamin card', () => {
  beforeEach(() => {
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    useTrackingStore.setState(useTrackingStore.getInitialState(), true);
    useAuthStore.setState({
      user: { id: 'user-1', first_name: 'Alex', pregnancy_start_date: '2026-01-01' } as never,
    });
    logWater.mockImplementation(async () => ({ id: 'water-1', amount_ml: 250, logged_at: new Date().toISOString() }));
    logVitamin.mockResolvedValue({ id: 'vitamin-1' });
    afterWaterLogged.mockResolvedValue(0);
    afterVitaminLogged.mockResolvedValue(0);
  });

  it('logs the current vitamin and advances the card to the next one', async () => {
    const screen = await renderWithProviders(<HomeScreen />);

    expect(screen.getByText('Prenatal Multivitamin')).toBeTruthy();
    expect(screen.queryByText('Folic Acid')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Log Prenatal Multivitamin' }));

    await waitFor(() => expect(logVitamin).toHaveBeenCalledWith('user-1', 'Prenatal Multivitamin'));
    await waitFor(() => expect(screen.getByText('Folic Acid')).toBeTruthy());
    expect(screen.queryByText('Prenatal Multivitamin')).toBeNull();
    expect(afterVitaminLogged).toHaveBeenCalledWith('prenatal');

    await fireEvent.press(screen.getByRole('button', { name: 'Log Folic Acid' }));
    await waitFor(() => expect(screen.getByText('Iron Supplement')).toBeTruthy());
    expect(screen.queryByText('Folic Acid')).toBeNull();
  });

  it('restores the vitamin when saving fails', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    logVitamin.mockRejectedValue(new Error('offline'));
    const screen = await renderWithProviders(<HomeScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Log Prenatal Multivitamin' }));

    await waitFor(() => expect(alert).toHaveBeenCalledWith('Not saved', expect.any(String)));
    expect(screen.getByText('Prenatal Multivitamin')).toBeTruthy();
    expect(screen.queryByText('Folic Acid')).toBeNull();
  });

  it('shows a done state once every vitamin is logged', async () => {
    useTrackingStore.setState({ vitaminsTaken: ['prenatal', 'folic_acid', 'iron', 'dha'] });
    const screen = await renderWithProviders(<HomeScreen />);

    expect(screen.getByText('All taken')).toBeTruthy();
    const button = screen.getByRole('button', { name: 'All vitamins taken' });
    expect(button.props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('logs water when tapping anywhere on the water card without +250ml copy', async () => {
    const screen = await renderWithProviders(<HomeScreen />);

    expect(screen.queryByText('+250ml')).toBeNull();
    expect(screen.queryByText(/Undo last glass/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Add 250 ml water' }));

    await waitFor(() => expect(logWater).toHaveBeenCalledWith('user-1', 250, 2000));
    await waitFor(() => expect(useTrackingStore.getState().todayWater).toBe(250));
    expect(screen.getByRole('button', { name: 'Undo last glass (250 ml)' })).toBeTruthy();
  });

  it('reflects renamed and hidden default vitamins in the home shortcut', async () => {
    useTrackingStore.setState({
      hiddenDefaultVitamins: ['prenatal'],
      renamedDefaultVitamins: { folic_acid: 'Methylfolate' },
    });
    const screen = await renderWithProviders(<HomeScreen />);

    expect(screen.getByText('Methylfolate')).toBeTruthy();
    expect(screen.queryByText('Prenatal Multivitamin')).toBeNull();
  });

  it('redirects Track shortcuts with focus and section params', async () => {
    const push = router.push as jest.Mock;
    push.mockClear();
    const screen = await renderWithProviders(<HomeScreen />);

    await fireEvent.press(screen.getByText('View All'));
    expect(push).toHaveBeenLastCalledWith({
      pathname: '/(tabs)/track',
      params: expect.objectContaining({ tab: 'all', focus: expect.any(String) }),
    });

    await fireEvent.press(screen.getByText('Weight & Body'));
    expect(push).toHaveBeenLastCalledWith({
      pathname: '/(tabs)/track',
      params: expect.objectContaining({ tab: 'weight', focus: expect.any(String) }),
    });
  });

  it('shows calm waiting mode with OB-Lock badge at 41+2 and saves still-waiting confirmation', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 5, 10, 12, 0, 0));
    const updateUserProfile = authService.updateUserProfile as jest.Mock;
    const waitingUser = {
      id: 'user-1',
      first_name: 'Alex',
      pregnancy_start_date: '2025-08-25',
      dating_source: 'doctor_edd',
      locked_due_date: '2026-06-01',
      ob_lock_enabled: true,
      still_waiting_confirmed_at: null,
    };
    updateUserProfile.mockResolvedValue({
      ...waitingUser,
      still_waiting_confirmed_at: '2026-06-10T10:00:00.000Z',
    });
    useAuthStore.setState({ user: waitingUser as never });

    const screen = await renderWithProviders(<HomeScreen />);

    expect(screen.getByText('Week 41+2')).toBeTruthy();
    expect(screen.getByText('OB-LOCKED')).toBeTruthy();
    expect(screen.getByText('Waiting calmly for baby')).toBeTruthy();
    expect(screen.getByText('+9d past EDD · Waiting')).toBeTruthy();
    expect(screen.queryByText(/welcome, baby/i)).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: "No, baby hasn't arrived yet" }));

    await waitFor(() =>
      expect(updateUserProfile).toHaveBeenCalledWith('user-1', {
        still_waiting_confirmed_at: expect.any(String),
      })
    );
    expect(await screen.findByText(/we are right here waiting with you/i)).toBeTruthy();
    jest.useRealTimers();
  });
});
