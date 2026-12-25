import React from 'react';
import { Alert, Share } from 'react-native';
import PregnancyCardScreen from './pregnancy-card';
import { authService } from '@/features/auth/services/authService';
import { useAuthStore } from '@/stores/authStore';
import { fireEvent, renderWithProviders, waitFor } from '../../test/testUtils';

jest.mock('expo-router', () => ({ router: { back: jest.fn() } }));
jest.mock('@/features/auth/services/authService', () => ({ authService: { updateUserProfile: jest.fn() } }));
jest.mock('react-native-qrcode-svg', () => 'QRCode');

const update = authService.updateUserProfile as jest.Mock;
const user = { id: 'user-1', first_name: 'Alex', pregnancy_start_date: '2026-06-01', blood_type: null, emergency_contact: '112', medical_notes: null };

describe('PregnancyCardScreen health details', () => {
  beforeEach(() => {
    jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    update.mockReset();
    update.mockResolvedValue(user);
    useAuthStore.setState({ user: user as never });
  });

  it('never saves a blood type the user did not choose', async () => {
    const screen = await renderWithProviders(<PregnancyCardScreen />);
    await fireEvent.press(screen.getByText('Edit'));
    await fireEvent.press(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => expect(update).toHaveBeenCalledWith('user-1', expect.objectContaining({ blood_type: null })));
  });

  it('forgets edits that were cancelled', async () => {
    const screen = await renderWithProviders(<PregnancyCardScreen />);
    await fireEvent.press(screen.getByText('Edit'));
    await fireEvent.press(screen.getByText('AB-'));
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    await fireEvent.press(screen.getByText('Edit'));
    await fireEvent.press(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => expect(update).toHaveBeenCalledWith('user-1', expect.objectContaining({ blood_type: null })));
  });

  it('shows and shares no week, size or due date after a loss', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    useAuthStore.setState({ user: { ...user, pregnancy_status: 'paused_loss', blood_type: 'A+' } as never });
    const screen = await renderWithProviders(<PregnancyCardScreen />);

    expect(screen.getByText('Health Card')).toBeTruthy();
    expect(screen.queryByText(/week|trimester|days remaining|size/i)).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: /Share/ }));
    await waitFor(() => expect(share).toHaveBeenCalled());
    const { message } = share.mock.calls[0][0] as { message: string };
    expect(message).toContain('Blood Type: A+');
    expect(message).not.toMatch(/week|bab|size|due|days/i);
  });
});
