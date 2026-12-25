import React from 'react';
import ProfileScreen from './profile';
import { useAuthStore } from '@/stores/authStore';
import { renderWithProviders } from '../../test/testUtils';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn() } }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('@/features/auth/hooks/useAuth', () => ({ useAuth: () => ({ signOut: jest.fn() }) }));

const user = { id: 'user-1', first_name: 'Alex', pregnancy_start_date: '2026-06-01', pregnancy_status: 'active' };

describe('ProfileScreen', () => {
  it('shows the timeline of an active pregnancy', async () => {
    useAuthStore.setState({ user: user as never });
    const screen = await renderWithProviders(<ProfileScreen />);
    expect(screen.getByText('CURRENT WEEK')).toBeTruthy();
    expect(screen.getByText('Pregnancy Card')).toBeTruthy();
  });

  it('shows no week or due date after a loss', async () => {
    useAuthStore.setState({ user: { ...user, pregnancy_status: 'paused_loss' } as never });
    const screen = await renderWithProviders(<ProfileScreen />);
    expect(screen.getByText('Your timeline is paused')).toBeTruthy();
    expect(screen.queryByText(/WEEK|DUE|Pregnancy/)).toBeNull();
  });
});
