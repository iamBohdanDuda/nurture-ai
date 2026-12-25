import React from 'react';
import { Alert, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { VitaminChecklist } from './VitaminChecklist';
import { trackingService } from '../services/trackingService';
import { reminderService } from '@/features/notifications/services/reminderService';
import { useAuthStore } from '@/stores/authStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { fireEvent, renderWithProviders, waitFor } from '../../../../test/testUtils';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
}));

jest.mock('../services/trackingService', () => ({
  trackingService: { logVitamin: jest.fn(), deleteVitaminToday: jest.fn() },
}));

jest.mock('@/features/notifications/services/reminderService', () => ({
  reminderService: { afterVitaminLogged: jest.fn(async () => 0), syncNotificationsForUser: jest.fn(async () => 0) },
}));

jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const ReactLib = require('react');
  const { View: RNView } = require('react-native');
  const MockSwipeable = ReactLib.forwardRef(function MockSwipeable(
    props: {
      children: React.ReactNode;
      renderRightActions?: (
        progress: unknown,
        translation: unknown,
        methods: { close: jest.Mock; openLeft: jest.Mock; openRight: jest.Mock; reset: jest.Mock }
      ) => React.ReactNode;
    },
    ref: React.Ref<unknown>
  ) {
    const methods = {
      close: jest.fn(),
      openLeft: jest.fn(),
      openRight: jest.fn(),
      reset: jest.fn(),
    };
    ReactLib.useImperativeHandle(ref, () => methods);
    return ReactLib.createElement(
      RNView,
      null,
      props.children,
      props.renderRightActions?.({}, {}, methods)
    );
  });
  return { __esModule: true, default: MockSwipeable };
});

const logVitamin = trackingService.logVitamin as jest.Mock;
const deleteVitaminToday = trackingService.deleteVitaminToday as jest.Mock;
const syncReminders = reminderService.syncNotificationsForUser as jest.Mock;

describe('VitaminChecklist', () => {
  beforeEach(() => {
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    useTrackingStore.setState(useTrackingStore.getInitialState(), true);
    useAuthStore.setState({ user: { id: 'user-1' } as never });
    logVitamin.mockReset();
    logVitamin.mockResolvedValue({ id: 'vitamin-1' });
    deleteVitaminToday.mockReset();
    deleteVitaminToday.mockResolvedValue(undefined);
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

  it('keeps the row fill opaque so the swipe actions stay hidden until swiped', async () => {
    const screen = await renderWithProviders(<VitaminChecklist />);
    // The row container is the direct parent of the vitamin name text
    const row = screen.getByText('Prenatal Multivitamin').parent;

    expect(StyleSheet.flatten(row?.props.style).backgroundColor).toBe('#FFFFFF');
  });

  it('deletes the record of an unticked vitamin and brings its reminder back', async () => {
    useTrackingStore.setState({ vitaminsTaken: ['prenatal'] });
    const screen = await renderWithProviders(<VitaminChecklist />);

    await fireEvent.press(screen.getByRole('checkbox', { name: 'Prenatal Multivitamin' }));

    await waitFor(() => expect(deleteVitaminToday).toHaveBeenCalledWith('user-1', 'Prenatal Multivitamin'));
    expect(logVitamin).not.toHaveBeenCalled();
    expect(useTrackingStore.getState().vitaminsTaken).not.toContain('prenatal');
    await waitFor(() => expect(syncReminders).toHaveBeenCalledWith('user-1'));
  });

  it('keeps the tick when its record cannot be deleted', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    deleteVitaminToday.mockRejectedValue(new Error('offline'));
    useTrackingStore.setState({ vitaminsTaken: ['prenatal'] });
    const screen = await renderWithProviders(<VitaminChecklist />);

    await fireEvent.press(screen.getByRole('checkbox', { name: 'Prenatal Multivitamin' }));

    await waitFor(() => expect(alert).toHaveBeenCalledWith('Not saved', expect.any(String)));
    expect(useTrackingStore.getState().vitaminsTaken).toContain('prenatal');
  });

  it('adds, edits, and removes a custom vitamin via swipe actions', async () => {
    const screen = await renderWithProviders(<VitaminChecklist />);
    await fireEvent.changeText(screen.getByPlaceholderText('Add custom vitamin (e.g. B12)'), 'Vitamin D');
    await fireEvent.press(screen.getByRole('button', { name: '+ Add' }));

    expect(useTrackingStore.getState().customVitamins).toHaveLength(1);
    expect(screen.getByText('Vitamin D')).toBeTruthy();
    expect(screen.getByText('Custom: 1/15')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Edit Vitamin D' }));
    await fireEvent.changeText(screen.getByPlaceholderText('Vitamin name'), 'Vitamin D3');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    expect(screen.getByText('Vitamin D3')).toBeTruthy();
    expect(useTrackingStore.getState().customVitamins[0].name).toBe('Vitamin D3');

    await fireEvent.press(screen.getByRole('button', { name: 'Remove Vitamin D3' }));

    expect(useTrackingStore.getState().customVitamins).toHaveLength(0);
  });

  it('edits and removes a default vitamin via swipe actions', async () => {
    const screen = await renderWithProviders(<VitaminChecklist />);

    await fireEvent.press(screen.getByRole('button', { name: 'Edit Folic Acid' }));
    await fireEvent.changeText(screen.getByPlaceholderText('Vitamin name'), 'Methylfolate');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    expect(screen.getByText('Methylfolate')).toBeTruthy();
    expect(useTrackingStore.getState().renamedDefaultVitamins.folic_acid).toBe('Methylfolate');

    await fireEvent.press(screen.getByRole('button', { name: 'Remove Methylfolate' }));

    expect(screen.queryByText('Methylfolate')).toBeNull();
    expect(useTrackingStore.getState().hiddenDefaultVitamins).toContain('folic_acid');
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
