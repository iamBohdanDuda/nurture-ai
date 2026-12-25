import React from 'react';
import { PregnancyCalendarScreen } from './PregnancyCalendarScreen';
import { trackingService } from '@/features/tracking/services/trackingService';
import { useAuthStore } from '@/stores/authStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { fireEvent, renderWithProviders, waitFor } from '../../../../test/testUtils';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('@/features/tracking/services/trackingService', () => ({ trackingService: { fetchLogs: jest.fn() } }));

const fetchLogs = trackingService.fetchLogs as jest.Mock;
const NOW = new Date(2026, 11, 20, 12);
/** Local time on purpose: just before and after midnight is where UTC and local days differ. */
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).toISOString();

const logs = {
  hydration: [
    { id: 'w1', amount_ml: 250, logged_at: at(5, 0, 10) },
    { id: 'w2', amount_ml: 500, logged_at: at(5, 23, 50) },
    { id: 'w3', amount_ml: 250, logged_at: at(6, 0, 10) },
  ],
  symptoms: [{ id: 's1', symptom_name: 'Nausea', severity: 3, logged_at: at(5, 0, 20) }],
  meals: [{ id: 'm1', meal_name: 'Porridge', calories: 351, logged_at: at(5, 8) }],
  vitamins: [{ id: 'v1', vitamin_name: 'Iron Supplement', logged_at: at(5, 7) }],
  weight: [{ id: 'k1', weight_kg: 65.5, logged_at: at(5, 7) }],
  kicks: [{ id: 'c1', baby_label: 'Mia', kick_count: 10, duration_seconds: 1500, logged_at: at(5, 20) }],
  glucose: [{ id: 'g1', value_mgdl: 98, measurement_context: 'fasting', logged_at: at(5, 7) }],
  bloodPressure: [{ id: 'b1', systolic_mmhg: 118, diastolic_mmhg: 76, pulse_bpm: null, logged_at: at(5, 23, 59) }],
};
const user = { id: 'user-1', pregnancy_start_date: '2026-07-01', pregnancy_status: 'active', glucose_unit: 'mg/dL' };

describe('PregnancyCalendarScreen', () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'queueMicrotask', 'nextTick'], now: NOW });
    useTrackingStore.setState(useTrackingStore.getInitialState(), true);
    useAuthStore.setState({ user: user as never });
    fetchLogs.mockReset().mockResolvedValue(logs);
  });
  afterEach(() => jest.useRealTimers());

  it('lists everything logged on the tapped local day, and nothing from the next one', async () => {
    const screen = await renderWithProviders(<PregnancyCalendarScreen />);
    expect(await screen.findByText('Nothing logged on this day.')).toBeTruthy();

    await fireEvent.press(await screen.findByRole('button', { name: 'Saturday, December 5, has logs' }));

    for (const label of [
      'Water: 750 ml',
      'Vitamins: Iron Supplement, 7:00 AM',
      'Nutrition: Porridge, 351 kcal, 8:00 AM',
      'Weight: 65.5 kg, 7:00 AM',
      'Kicks: Mia: 10 kicks in 25 min, 8:00 PM',
      'Symptoms: Nausea, severity 3 of 5, 12:20 AM',
      /^Glucose: 98 mg\/dL, .+, 7:00 AM$/,
      /^Blood pressure: 118\/76.*, 11:59 PM$/,
    ]) {
      expect(screen.getByLabelText(label)).toBeTruthy();
    }
    expect(fetchLogs).toHaveBeenCalledWith('user-1', {
      from: new Date(2026, 11, 1).toISOString(),
      to: new Date(2027, 0, 1).toISOString(),
    });
  });

  it('says when logs could not be loaded instead of "nothing logged"', async () => {
    fetchLogs.mockRejectedValueOnce(new Error('offline'));
    const screen = await renderWithProviders(<PregnancyCalendarScreen />);

    await fireEvent.press(await screen.findByRole('button', { name: 'Try Again' }));
    expect(await screen.findByText('Nothing logged on this day.')).toBeTruthy();
  });

  it('keeps the logs but shows no week, stage or due date after a loss', async () => {
    useAuthStore.setState({ user: { ...user, pregnancy_status: 'paused_loss' } as never });
    const screen = await renderWithProviders(<PregnancyCalendarScreen />);

    await waitFor(() => expect(screen.getByText('Nothing logged on this day.')).toBeTruthy());
    expect(screen.queryByText(/week|\bW\d|trim|due date|to go|milestone|checkup/i)).toBeNull();
    expect(screen.getByRole('button', { name: 'Saturday, December 5, has logs' })).toBeTruthy();
  });
});
