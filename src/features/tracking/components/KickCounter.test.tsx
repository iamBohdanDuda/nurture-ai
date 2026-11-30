import React from 'react';
import { Alert } from 'react-native';
import { KickCounter } from './KickCounter';
import { trackingService } from '../services/trackingService';
import { useAuthStore } from '@/stores/authStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { act, fireEvent, renderWithProviders, waitFor } from '../../../../test/testUtils';

jest.mock('../services/trackingService', () => ({
  trackingService: { logKickSession: jest.fn() },
}));

const saveKick = trackingService.logKickSession as jest.Mock;
const savedKick = {
  id: 'kick-1', user_id: 'user-1', kick_count: 2, duration_seconds: 3,
  pregnancy_week: 20, notes: null, logged_at: '2026-11-29T12:00:03.000Z',
};

describe('KickCounter', () => {
  beforeEach(() => {
    // Frozen clock: the expected pregnancy week depends on "today".
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-11-29T12:00:00.000Z'));
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    useTrackingStore.setState(useTrackingStore.getInitialState(), true);
    useAuthStore.setState({
      user: { id: 'user-1', pregnancy_start_date: '2026-07-05' } as never,
    });
    saveKick.mockResolvedValue(savedKick);
  });

  it('starts on the first kick and tracks elapsed session time', async () => {
    const screen = await renderWithProviders(<KickCounter />);
    await fireEvent.press(screen.getByText('TAP TO COUNT'));
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(screen.getByText('00:03')).toBeTruthy();
    expect(screen.getByText('1')).toBeTruthy();
  });

  it('saves the measured session once and resets the active counter', async () => {
    const screen = await renderWithProviders(<KickCounter />);
    await fireEvent.press(screen.getByText('TAP TO COUNT'));
    await fireEvent.press(screen.getByText('TAP TO COUNT'));
    await fireEvent.press(screen.getByRole('button', { name: 'Save Session' }));

    await waitFor(() => expect(saveKick).toHaveBeenCalledWith('user-1', 2, expect.any(Number), 21));
    expect(useTrackingStore.getState().kickLogs).toEqual([savedKick]);
    expect(await screen.findByText(/2 Kicks in/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save Session' })).toBeNull();
  });

  it('retains the session for retry when persistence fails', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    saveKick.mockRejectedValue(new Error('offline'));
    const screen = await renderWithProviders(<KickCounter />);
    await fireEvent.press(screen.getByText('TAP TO COUNT'));
    await fireEvent.press(screen.getByRole('button', { name: 'Save Session' }));

    await waitFor(() => expect(alert).toHaveBeenCalledWith('Not saved', expect.any(String)));
    expect(useTrackingStore.getState().kickLogs).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Save Session' })).toBeTruthy();
    expect(screen.getByText('1')).toBeTruthy();
  });
});
