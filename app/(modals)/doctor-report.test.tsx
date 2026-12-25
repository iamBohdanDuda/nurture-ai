import React from 'react';
import { Share } from 'react-native';
import DoctorReportScreen from './doctor-report';
import { trackingService } from '@/features/tracking/services/trackingService';
import { useAuthStore } from '@/stores/authStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { fireEvent, renderWithProviders, waitFor } from '../../test/testUtils';

jest.mock('expo-router', () => ({ router: { back: jest.fn() } }));
jest.mock('expo-print', () => ({ printToFileAsync: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('@/features/tracking/services/trackingService', () => ({ trackingService: { fetchLogs: jest.fn() } }));

const fetchLogs = trackingService.fetchLogs as jest.Mock;
const kick = {
  id: 'k-1', user_id: 'user-1', kick_count: 12, duration_seconds: 900, pregnancy_week: 30,
  baby_label: 'Baby', session_id: null, notes: null, logged_at: new Date().toISOString(),
};
const logs = { hydration: [], symptoms: [], meals: [], vitamins: [], weight: [], kicks: [kick], glucose: [], bloodPressure: [] };

describe('DoctorReportScreen', () => {
  beforeEach(() => {
    fetchLogs.mockReset();
    useTrackingStore.setState(useTrackingStore.getInitialState(), true);
    useAuthStore.setState({
      user: { id: 'user-1', first_name: 'Alex', pregnancy_start_date: '2026-06-01', medical_notes: 'Penicillin allergy' } as never,
    });
  });

  it('reports the saved logs even when this phone has none', async () => {
    fetchLogs.mockResolvedValue(logs);
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    const screen = await renderWithProviders(<DoctorReportScreen />);

    expect(await screen.findByText('Baby: 1 sessions (12 kicks)')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Share Text Summary' }));
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(share.mock.calls[0][0]).toMatchObject({ message: expect.stringContaining('Penicillin allergy') });
  });

  it('refuses to export an empty report when the logs cannot be loaded', async () => {
    fetchLogs.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(logs);
    const screen = await renderWithProviders(<DoctorReportScreen />);

    const retry = await screen.findByRole('button', { name: 'Try Again' });
    expect(screen.queryByText(/No kick sessions/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Export Printable PDF' }).props.accessibilityState).toMatchObject({ disabled: true });

    await fireEvent.press(retry);
    expect(await screen.findByText('Baby: 1 sessions (12 kicks)')).toBeTruthy();
  });
});
