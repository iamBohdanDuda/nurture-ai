import React from 'react';
import { Alert } from 'react-native';
import { router } from 'expo-router';
import { VitaminChecklist } from './VitaminChecklist';
import { trackingService } from '../services/trackingService';
import { useAuthStore } from '@/stores/authStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { fireEvent, renderWithProviders, waitFor } from '../../../../test/testUtils';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
}));

jest.mock('../services/trackingService', () => ({
  trackingService: { logVitamin: jest.fn() },
}));

const logVitamin = trackingService.logVitamin as jest.Mock;

describe('VitaminChecklist', () => {
  beforeEach(() => {
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    useTrackingStore.setState(useTrackingStore.getInitialState(), true);
    useAuthStore.setState({ user: { id: 'user-1' } as never });
    logVitamin.mockReset();
    logVitamin.mockResolvedValue({ id: 'vitamin-1' });
  });

  it('syncs a ticked vitamin to the server and marks it as taken', async () => {
    const screen = await renderWithProviders(<VitaminChecklist />);
    const prenatal = screen.getByRole('checkbox', { name: 'Prenatal Multivitamin' });
    expect(prenatal.props.accessibilityState).toMatchObject({ checked: false });

    await fireEvent.press(prenatal);

    await waitFor(() => expect(logVitamin).toHaveBeenCalledWith('user-1', 'Prenatal Multivitamin'));
    expect(useTrackingStore.getState().vitaminsTaken).toContain('prenatal');
  });

  it('undoes the tick when the vitamin cannot be saved', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    logVitamin.mockRejectedValue(new Error('offline'));
    const screen = await renderWithProviders(<VitaminChecklist />);

    await fireEvent.press(screen.getByRole('checkbox', { name: 'Iron Supplement' }));

    await waitFor(() => expect(alert).toHaveBeenCalledWith('Not saved', expect.any(String)));
    expect(useTrackingStore.getState().vitaminsTaken).not.toContain('iron');
  });

  it('does not sync a vitamin that is being unticked', async () => {
    useTrackingStore.setState({ vitaminsTaken: ['prenatal'] });
    const screen = await renderWithProviders(<VitaminChecklist />);

    await fireEvent.press(screen.getByRole('checkbox', { name: 'Prenatal Multivitamin' }));

    expect(logVitamin).not.toHaveBeenCalled();
    expect(useTrackingStore.getState().vitaminsTaken).not.toContain('prenatal');
  });

  it('adds and removes a custom vitamin', async () => {
    const screen = await renderWithProviders(<VitaminChecklist />);
    await fireEvent.changeText(screen.getByPlaceholderText('Add custom vitamin (e.g. B12)'), 'Vitamin D');
    await fireEvent.press(screen.getByRole('button', { name: '+ Add' }));

    expect(useTrackingStore.getState().customVitamins).toHaveLength(1);
    expect(screen.getByText('Vitamin D')).toBeTruthy();
    expect(screen.getByText('Custom: 1/15')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Remove Vitamin D' }));

    expect(useTrackingStore.getState().customVitamins).toHaveLength(0);
  });

  it('ignores a blank custom vitamin name', async () => {
    const screen = await renderWithProviders(<VitaminChecklist />);
    const add = screen.getByRole('button', { name: '+ Add' });

    expect(add.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(add);

    expect(useTrackingStore.getState().customVitamins).toHaveLength(0);
  });

  it('opens notification settings from the vitamin shortcut', async () => {
    const screen = await renderWithProviders(<VitaminChecklist />);

    await fireEvent.press(screen.getByRole('button', { name: 'Open vitamin notification settings' }));

    expect(router.push).toHaveBeenCalledWith('/(modals)/reminders');
  });
});
