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
  pregnancy_week: 20, baby_label: 'Baby', session_id: null, notes: null, logged_at: '2026-11-29T12:00:03.000Z',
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

    await waitFor(() =>
      expect(saveKick).toHaveBeenCalledWith('user-1', 2, expect.any(Number), 21, undefined, {
        babyLabel: 'Baby',
        sessionId: null,
      })
    );
    expect(useTrackingStore.getState().kickLogs).toEqual([savedKick]);
    expect(await screen.findByText(/2 Kicks in/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save Session' })).toBeNull();
  });

  it('tracks and saves separate counts for Baby A and Baby B in a twin pregnancy', async () => {
    useAuthStore.setState({
      user: {
        id: 'user-1',
        pregnancy_start_date: '2026-07-05',
        baby_count: 2,
        baby_labels: ['Baby A', 'Baby B'],
      } as never,
    });
    saveKick.mockImplementation(
      async (_userId: string, count: number, dur: number, week: number, _notes: unknown, opts: { babyLabel: string; sessionId: string }) => ({
        id: `kick-${opts.babyLabel}`,
        user_id: 'user-1',
        kick_count: count,
        duration_seconds: dur,
        pregnancy_week: week,
        baby_label: opts.babyLabel,
        session_id: opts.sessionId,
        notes: null,
        logged_at: '2026-11-29T12:00:03.000Z',
      })
    );

    const screen = await renderWithProviders(<KickCounter />);
    await fireEvent.press(screen.getByRole('button', { name: 'Record kick for Baby A' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Record kick for Baby A' }));
    await fireEvent.press(screen.getByRole('button', { name: /Select Baby B/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Record kick for Baby B' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save Session' }));

    await waitFor(() => expect(saveKick).toHaveBeenCalledTimes(2));
    expect(saveKick.mock.calls[0][1]).toBe(2);
    expect(saveKick.mock.calls[0][5].babyLabel).toBe('Baby A');
    expect(saveKick.mock.calls[1][1]).toBe(1);
    expect(saveKick.mock.calls[1][5].babyLabel).toBe('Baby B');
    expect(saveKick.mock.calls[0][5].sessionId).toBeTruthy();
    expect(saveKick.mock.calls[0][5].sessionId).toBe(saveKick.mock.calls[1][5].sessionId);
  });

  it('keeps counting time and kicks after the screen is left', async () => {
    const first = await renderWithProviders(<KickCounter />);
    await fireEvent.press(first.getByText('TAP TO COUNT'));
    await first.unmount();
    // Nothing ticks while the phone is locked or another tab is open; only the clock moves on.
    jest.setSystemTime(new Date('2026-11-29T12:20:00.000Z'));

    const second = await renderWithProviders(<KickCounter />);
    expect(second.getByText('20:00')).toBeTruthy();
    await fireEvent.press(second.getByRole('button', { name: 'Save Session' }));
    await waitFor(() => expect(saveKick).toHaveBeenCalledWith('user-1', 1, 1200, 21, undefined, expect.anything()));
    expect(useTrackingStore.getState().kickSession).toBeNull();
  });

  it('does not save the first twin again when the second one fails', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    useAuthStore.setState({
      user: { id: 'user-1', pregnancy_start_date: '2026-07-05', baby_count: 2, baby_labels: ['Baby A', 'Baby B'] } as never,
    });
    saveKick.mockReset();
    saveKick.mockResolvedValueOnce(savedKick).mockRejectedValueOnce(new Error('offline')).mockResolvedValue(savedKick);
    const screen = await renderWithProviders(<KickCounter />);
    await fireEvent.press(screen.getByRole('button', { name: 'Record kick for Baby A' }));
    await fireEvent.press(screen.getByRole('button', { name: /Select Baby B/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Record kick for Baby B' }));

    await fireEvent.press(screen.getByRole('button', { name: 'Save Session' }));
    await waitFor(() => expect(saveKick).toHaveBeenCalledTimes(2));
    await fireEvent.press(await screen.findByRole('button', { name: 'Save Session' }));

    await waitFor(() => expect(saveKick).toHaveBeenCalledTimes(3));
    expect(saveKick.mock.calls.map((call) => call[5].babyLabel)).toEqual(['Baby A', 'Baby B', 'Baby B']);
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
