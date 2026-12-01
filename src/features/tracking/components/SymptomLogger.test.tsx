import React from 'react';
import { Alert } from 'react-native';
import { SymptomLogger } from './SymptomLogger';
import { trackingService } from '../services/trackingService';
import { useAuthStore } from '@/stores/authStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { fireEvent, renderWithProviders, waitFor } from '../../../../test/testUtils';

jest.mock('../services/trackingService', () => ({
  trackingService: { logSymptom: jest.fn() },
}));

const logSymptom = trackingService.logSymptom as jest.Mock;

const savedLog = {
  id: 'symptom-1', user_id: 'user-1', symptom_name: 'Nausea', severity: 4,
  pregnancy_week: 21, notes: null, logged_at: '2026-11-29T12:00:00.000Z',
};

describe('SymptomLogger', () => {
  beforeEach(() => {
    // Frozen clock: the expected pregnancy week depends on "today".
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-11-29T12:00:00.000Z'));
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    useTrackingStore.setState(useTrackingStore.getInitialState(), true);
    useAuthStore.setState({
      user: { id: 'user-1', pregnancy_start_date: '2026-07-05' } as never,
    });
    logSymptom.mockReset();
    logSymptom.mockResolvedValue(savedLog);
  });

  it('logs the selected symptom with the chosen severity and pregnancy week', async () => {
    const screen = await renderWithProviders(<SymptomLogger />);
    await fireEvent.press(screen.getByText('Nausea'));
    await fireEvent.press(screen.getByText('4'));

    await fireEvent.press(screen.getByRole('button', { name: 'Log Nausea (4/5)' }));

    await waitFor(() => expect(logSymptom).toHaveBeenCalledWith('user-1', 'Nausea', 4, 21));
    expect(useTrackingStore.getState().symptomLogs).toEqual([savedLog]);
    expect(screen.queryByRole('button', { name: 'Log Nausea (4/5)' })).toBeNull();
  });

  it('keeps the selection so the symptom can be logged again when saving fails', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    logSymptom.mockRejectedValue(new Error('offline'));
    const screen = await renderWithProviders(<SymptomLogger />);
    await fireEvent.press(screen.getByText('Nausea'));

    await fireEvent.press(screen.getByRole('button', { name: 'Log Nausea (2/5)' }));

    await waitFor(() => expect(alert).toHaveBeenCalledWith('Not saved', expect.any(String)));
    expect(useTrackingStore.getState().symptomLogs).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Log Nausea (2/5)' })).toBeTruthy();
  });

  it('does not write to the server without a signed-in user', async () => {
    useAuthStore.setState({ user: null });
    const screen = await renderWithProviders(<SymptomLogger />);
    await fireEvent.press(screen.getByText('Nausea'));

    await fireEvent.press(screen.getByRole('button', { name: 'Log Nausea (2/5)' }));

    expect(logSymptom).not.toHaveBeenCalled();
    expect(useTrackingStore.getState().symptomLogs).toHaveLength(0);
  });
});
