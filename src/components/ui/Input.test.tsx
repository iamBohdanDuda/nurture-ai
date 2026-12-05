import React from 'react';
import { Text } from 'react-native';
import { Input } from './Input';
import { fireEvent, renderWithProviders } from '../../../test/testUtils';

describe('Input', () => {
  it('toggles password visibility when secureTextEntry is enabled', async () => {
    const screen = await renderWithProviders(
      <Input label="Password" placeholder="Enter password" secureTextEntry />
    );

    const input = screen.getByPlaceholderText('Enter password');
    expect(input.props.secureTextEntry).toBe(true);

    await fireEvent.press(screen.getByRole('button', { name: 'Show password' }));
    expect(screen.getByPlaceholderText('Enter password').props.secureTextEntry).toBe(false);

    await fireEvent.press(screen.getByRole('button', { name: 'Hide password' }));
    expect(screen.getByPlaceholderText('Enter password').props.secureTextEntry).toBe(true);
  });

  it('keeps password visibility toggle disabled when the field is not editable', async () => {
    const screen = await renderWithProviders(
      <Input label="New Password" placeholder="Min. 6 characters" secureTextEntry editable={false} />
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Show new password' }));
    expect(screen.getByPlaceholderText('Min. 6 characters').props.secureTextEntry).toBe(true);
  });

  it('renders custom rightIcon on non-password inputs', async () => {
    const screen = await renderWithProviders(
      <Input label="Email" placeholder="you@example.com" rightIcon={<Text>OK</Text>} />
    );

    expect(screen.getByText('OK')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Show/i })).toBeNull();
  });
});
