import React from 'react';
import { Alert } from 'react-native';
import { WeightLogger } from './WeightLogger';
import { trackingService } from '../services/trackingService';
import { useAuthStore } from '@/stores/authStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { fireEvent, renderWithProviders, waitFor } from '../../../../test/testUtils';

jest.mock('../services/trackingService', () => ({
  trackingService: { logWeight: jest.fn() },
}));

const logWeight = trackingService.logWeight as jest.Mock;

describe('WeightLogger', () => {
  beforeEach(() => {
    // Frozen clock: the expected pregnancy week depends on "today".
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-11-29T12:00:00.000Z'));
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    useTrackingStore.setState(useTrackingStore.getInitialState(), true);
    useAuthStore.setState({
      user: { id: 'user-1', pregnancy_start_date: '2026-07-05' } as never,
    });
    logWeight.mockReset();
    logWeight.mockImplementation(async (_u: string, kg: number, week: number) => ({
      id: 'weight-1',
      user_id: 'user-1',
      weight_kg: kg,
      pregnancy_week: week,
      notes: null,
      logged_at: '2026-11-29T12:00:00.000Z',
    }));
  });

  it('saves the weight with the pregnancy week and shows it for today', async () => {
    const screen = await renderWithProviders(<WeightLogger />);
    await fireEvent.changeText(screen.getByPlaceholderText('e.g. 68.5'), '68.5');

    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(logWeight).toHaveBeenCalledWith('user-1', 68.5, 21));
    expect(useTrackingStore.getState().todayWeight).toBe(68.5);
    expect(await screen.findByText('Logged today: 68.5 kg')).toBeTruthy();
  });

  it('converts pounds to kilograms and displays the chosen unit', async () => {
    useTrackingStore.setState({ weightUnit: 'lbs' });
    const screen = await renderWithProviders(<WeightLogger />);
    await fireEvent.changeText(screen.getByPlaceholderText('e.g. 150'), '150');

    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(logWeight).toHaveBeenCalledWith('user-1', 68.04, 21));
    expect(useTrackingStore.getState().todayWeight).toBe(68.04);
    expect(await screen.findByText('Logged today: 150 lbs')).toBeTruthy();
  });

  it('keeps the local weight unchanged when the server save fails', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    logWeight.mockRejectedValue(new Error('offline'));
    const screen = await renderWithProviders(<WeightLogger />);
    await fireEvent.changeText(screen.getByPlaceholderText('e.g. 68.5'), '68.5');

    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(alert).toHaveBeenCalledWith('Not saved', expect.any(String)));
    expect(useTrackingStore.getState().todayWeight).toBeNull();
  });

  it('reads a decimal comma', async () => {
    const screen = await renderWithProviders(<WeightLogger />);
    await fireEvent.changeText(screen.getByPlaceholderText('e.g. 68.5'), '65,5');

    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(logWeight).toHaveBeenCalledWith('user-1', 65.5, 21));
  });

  it.each(['abc', '655'])('explains why it cannot save "%s"', async (typed) => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const screen = await renderWithProviders(<WeightLogger />);
    await fireEvent.changeText(screen.getByPlaceholderText('e.g. 68.5'), typed);

    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    expect(alert).toHaveBeenCalledWith('Check your weight', expect.stringContaining('25 kg'));
    expect(logWeight).not.toHaveBeenCalled();
    expect(useTrackingStore.getState().todayWeight).toBeNull();
  });
});
