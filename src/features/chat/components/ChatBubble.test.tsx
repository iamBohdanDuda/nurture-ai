import React from 'react';
import { Alert } from 'react-native';
import { ChatBubble } from './ChatBubble';
import { UserMemoryModal } from './UserMemoryModal';
import { act, fireEvent, renderWithProviders, waitFor } from '../../../../test/testUtils';

jest.mock('react-native-gifted-chat', () => ({ Bubble: () => null, Time: () => null }));

describe('ChatBubble report', () => {
  const message = { _id: 'message-1', text: 'Unsafe advice', createdAt: new Date(), user: { _id: 'ai' } };

  async function report(onReport: jest.Mock) {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    alert.mockClear();
    const screen = await renderWithProviders(<ChatBubble {...({ currentMessage: message } as any)} onReport={onReport} />);
    await fireEvent.press(screen.getByRole('button', { name: /Report/ }));
    expect(onReport).not.toHaveBeenCalled(); // asks first
    const buttons = alert.mock.calls[0][2] as Array<{ text: string; onPress?: () => unknown }>;
    await act(async () => { await buttons.find((button) => button.text === 'Report')?.onPress?.(); });
    return alert;
  }

  it('thanks the user only once the report is stored', async () => {
    const onReport = jest.fn().mockResolvedValue(undefined);
    const alert = await report(onReport);
    expect(onReport).toHaveBeenCalledWith('message-1', 'Unsafe advice');
    expect(alert).toHaveBeenLastCalledWith('Report saved', expect.any(String));
  });

  it('says so when the report could not be stored', async () => {
    const alert = await report(jest.fn().mockRejectedValue(new Error('offline')));
    expect(alert).toHaveBeenLastCalledWith('Not reported', expect.any(String));
  });
});

describe('UserMemoryModal', () => {
  it('offers a retry, not an empty editor, when the notes could not be loaded', async () => {
    const onRetry = jest.fn();
    const screen = await renderWithProviders(
      <UserMemoryModal isVisible onClose={jest.fn()} userMemory="" onSaveMemory={jest.fn()} loadFailed onRetry={onRetry} />
    );
    expect(screen.queryByText('Add Notes Manually')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Try Again' }));
    await waitFor(() => expect(onRetry).toHaveBeenCalled());
  });
});
