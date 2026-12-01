import React from 'react';
import { LoginScreen } from './LoginScreen';
import { useAuth } from '../hooks/useAuth';
import { router } from 'expo-router';
import { fireEvent, renderWithProviders, waitFor } from '../../../../test/testUtils';

jest.mock('../hooks/useAuth');
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() } }));

const signIn = jest.fn();

describe('LoginScreen', () => {
  beforeEach(() => {
    signIn.mockReset();
    signIn.mockResolvedValue(undefined);
    (useAuth as jest.Mock).mockReturnValue({
      signIn,
      loading: false,
      error: null,
      clearError: jest.fn(),
    });
  });

  it('rejects an invalid email before contacting the identity service', async () => {
    const screen = await renderWithProviders(<LoginScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), 'not-an-email');
    await fireEvent.changeText(screen.getByPlaceholderText('••••••••'), 'secret12');

    await fireEvent.press(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByText('Please enter a valid email')).toBeTruthy();
    expect(signIn).not.toHaveBeenCalled();
  });

  it('signs in and opens the home tab', async () => {
    const screen = await renderWithProviders(<LoginScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), 'parent@example.com');
    await fireEvent.changeText(screen.getByPlaceholderText('••••••••'), 'secret12');

    await fireEvent.press(screen.getByRole('button', { name: 'Sign In' }));

    await waitFor(() => expect(signIn).toHaveBeenCalledWith('parent@example.com', 'secret12'));
    expect(router.replace).toHaveBeenCalledWith('/(tabs)/home');
  });

  it('shows the failure and stays on the screen when the sign-in is rejected', async () => {
    (useAuth as jest.Mock).mockReturnValue({
      signIn,
      loading: false,
      error: 'Invalid login credentials',
      clearError: jest.fn(),
    });
    signIn.mockRejectedValue(new Error('Invalid login credentials'));
    const screen = await renderWithProviders(<LoginScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), 'parent@example.com');
    await fireEvent.changeText(screen.getByPlaceholderText('••••••••'), 'wrongpass');

    await fireEvent.press(screen.getByRole('button', { name: 'Sign In' }));

    expect(signIn).toHaveBeenCalledWith('parent@example.com', 'wrongpass');
    expect(await screen.findByText('Invalid login credentials')).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });
});
