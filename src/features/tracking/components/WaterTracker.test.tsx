import React from 'react';
import { Alert } from 'react-native';
import { WaterTracker } from './WaterTracker';
import { trackingService } from '../services/trackingService';
import { reminderService } from '@/features/notifications/services/reminderService';
import { useAuthStore } from '@/stores/authStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { fireEvent, renderWithProviders, waitFor } from '../../../../test/testUtils';

jest.mock('../services/trackingService', () => ({
  trackingService: { logWater: jest.fn(), deleteWater: jest.fn() },
}));
jest.mock('@/features/notifications/services/reminderService', () => ({
  reminderService: {
    afterWaterLogged: jest.fn(async () => undefined),
    syncNotificationsForUser: jest.fn(async () => 0),
  },
}));

const logWater = trackingService.logWater as jest.Mock;
const deleteWater = trackingService.deleteWater as jest.Mock;

describe('WaterTracker', () => {
  beforeEach(() => {
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    useTrackingStore.setState(useTrackingStore.getInitialState(), true);
    useAuthStore.setState({ user: { id: 'user-1' } as never });
    logWater.mockResolvedValue({ id: 'water-1', amount_ml: 250, logged_at: new Date().toISOString() });
  });

  it('updates local hydration only after the server save succeeds', async () => {
    let finishSave: (value: { id: string; amount_ml: number; logged_at: string }) => void = () => {};
    logWater.mockImplementation(() => new Promise((resolve) => { finishSave = resolve; }));
    const screen = await renderWithProviders(<WaterTracker />);
    expect(screen.getByText('0 / 2000 ml · 0 glasses')).toBeTruthy();

    const pressed = fireEvent.press(screen.getByRole('button', { name: 'Add 250 ml water' }));
    expect(useTrackingStore.getState().todayWater).toBe(0);
    expect(useTrackingStore.getState().hydrationLogs).toHaveLength(0);

    finishSave({ id: 'water-1', amount_ml: 250, logged_at: new Date().toISOString() });
    await pressed;

    await waitFor(() => expect(screen.getByText('250 / 2000 ml · 1 glasses')).toBeTruthy());
    expect(logWater).toHaveBeenCalledWith('user-1', 250, 2000);
    expect(useTrackingStore.getState().hydrationLogs).toHaveLength(1);
  });

  it('does not count a glass and explains the failure when saving fails', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    logWater.mockRejectedValue(new Error('offline'));
    const screen = await renderWithProviders(<WaterTracker />);

    await fireEvent.press(screen.getByRole('button', { name: 'Add 250 ml water' }));

    await waitFor(() => expect(alert).toHaveBeenCalledWith('Not saved', expect.stringContaining('Could not save')));
    expect(useTrackingStore.getState().todayWater).toBe(0);
    expect(useTrackingStore.getState().hydrationLogs).toHaveLength(0);
  });

  it('does not create unowned local logs without a signed-in user', async () => {
    useAuthStore.setState({ user: null });
    const screen = await renderWithProviders(<WaterTracker />);
    await fireEvent.press(screen.getByRole('button', { name: 'Add 250 ml water' }));
    expect(logWater).not.toHaveBeenCalled();
    expect(useTrackingStore.getState().todayWater).toBe(0);
  });

  describe('undo', () => {
    const glass = (id: string, loggedAt = new Date()) =>
      ({ id, amount_ml: 250, logged_at: loggedAt.toISOString() }) as never;

    it('removes the last glass everywhere and plans the reminders again', async () => {
      deleteWater.mockResolvedValue(undefined);
      useTrackingStore.getState().addWaterLog(glass('water-1', new Date(Date.now() - 1000)));
      useTrackingStore.getState().addWaterLog(glass('water-2'));
      const screen = await renderWithProviders(<WaterTracker />);

      await fireEvent.press(screen.getByRole('button', { name: 'Undo last glass (250 ml)' }));

      await waitFor(() => expect(screen.getByText('250 / 2000 ml · 1 glasses')).toBeTruthy());
      expect(deleteWater).toHaveBeenCalledWith('user-1', 'water-2');
      expect(reminderService.syncNotificationsForUser).toHaveBeenCalledWith('user-1');
    });

    it('keeps the glass and says so when removing fails', async () => {
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
      deleteWater.mockRejectedValue(new Error('offline'));
      useTrackingStore.getState().addWaterLog(glass('water-1'));
      const screen = await renderWithProviders(<WaterTracker />);

      await fireEvent.press(screen.getByRole('button', { name: /Undo last glass/ }));

      await waitFor(() => expect(alert).toHaveBeenCalledWith('Not removed', expect.any(String)));
      expect(useTrackingStore.getState().todayWater).toBe(250);
    });

    it("does not offer to undo yesterday's glass", async () => {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      useTrackingStore.getState().addWaterLog(glass('water-1', yesterday));
      const screen = await renderWithProviders(<WaterTracker />);
      expect(screen.queryByText(/Undo last glass/)).toBeNull();
    });
  });
});
