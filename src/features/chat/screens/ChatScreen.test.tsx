import React from 'react';
import { Alert, Keyboard } from 'react-native';
import { router } from 'expo-router';
import { ChatScreen } from './ChatScreen';
import { useChat } from '../hooks/useChat';
import { useAuthStore } from '@/stores/authStore';
import { act, fireEvent, renderWithProviders, screen, waitFor } from '../../../../test/testUtils';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../hooks/useChat');
jest.mock('../components/ChatBubble', () => ({ ChatBubble: () => null }));
jest.mock('react-native-gifted-chat', () => ({
  Message: () => null,
  GiftedChat: ({ messages, renderChatEmpty }: any) => (messages.length ? null : renderChatEmpty()),
}));

const chats = [
  { id: 'c1', title: 'Morning sickness', created_at: new Date().toISOString() },
  { id: 'c2', title: 'Vitamins', created_at: '2026-11-29T10:00:00.000Z' },
];

function mockChat(overrides: Record<string, unknown> = {}) {
  const chat = {
    messages: [],
    isStreaming: false,
    isLoadingHistory: false,
    weeklyMessageCount: 6,
    weeklyMessageLimit: 10,
    isPremium: false,
    handleSend: jest.fn(),
    handleRegenerate: jest.fn(),
    handleSuggestedQuestion: jest.fn(),
    handleConfirmProposals: jest.fn(),
    handleDismissProposals: jest.fn(),
    canSendMessage: true,
    chats,
    isChatsError: false,
    refetchChats: jest.fn(),
    isHistoryError: false,
    refetchHistory: jest.fn(),
    activeChatId: 'c1',
    setActiveChatId: jest.fn(),
    reportResponse: jest.fn(),
    deleteChat: jest.fn().mockResolvedValue(undefined),
    userMemory: '',
    isMemoryError: false,
    refetchMemory: jest.fn(),
    updateUserMemory: jest.fn(),
    isUpdatingMemory: false,
    ...overrides,
  };
  (useChat as jest.Mock).mockReturnValue(chat);
  return chat;
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });

describe('ChatScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuthStore.setState({ user: { id: 'user-1', first_name: ' Alex ' } as never });
  });

  it('greets by name and sends a full question for a short button', async () => {
    const chat = mockChat();
    await renderWithProviders(<ChatScreen />);
    expect(screen.getByText('Hey Alex, how could I help:')).toBeTruthy();
    await fireEvent.press(button('Water log'));
    expect(chat.handleSuggestedQuestion).toHaveBeenCalledWith('How much water have I logged today?');
  });

  it('greets without a name, and offers no questions once the weekly limit is reached', async () => {
    useAuthStore.setState({ user: null });
    mockChat({ canSendMessage: false, weeklyMessageCount: 10 });
    await renderWithProviders(<ChatScreen />);
    expect(screen.getByText('Hey, how could I help:')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Water log' })).toBeNull();
    expect(screen.getByPlaceholderText('Message limit reached').props.editable).toBe(false);
  });

  it('does not pass a conversation that is loading or failed to load off as an empty one', async () => {
    mockChat({ isLoadingHistory: true });
    const loading = await renderWithProviders(<ChatScreen />);
    expect(screen.getByText('Loading chat history...')).toBeTruthy();
    expect(screen.queryByText(/how could I help/)).toBeNull();
    await loading.unmount();

    const chat = mockChat({ isHistoryError: true });
    await renderWithProviders(<ChatScreen />);
    expect(screen.queryByText(/how could I help/)).toBeNull();
    await fireEvent.press(button('Try Again'));
    expect(chat.refetchHistory).toHaveBeenCalled();
  });

  it('shows usage on the free plan only, and offers the upgrade when few messages are left', async () => {
    mockChat();
    const free = await renderWithProviders(<ChatScreen />);
    expect(screen.getByText('6/10 messages this week')).toBeTruthy();
    expect(screen.queryByText('Upgrade')).toBeNull();
    await free.unmount();

    mockChat({ weeklyMessageCount: 8 });
    const low = await renderWithProviders(<ChatScreen />);
    expect(screen.getByText('Upgrade')).toBeTruthy();
    await fireEvent.press(button(/^8 of 10 messages used this week, 2 left/));
    expect(router.push).toHaveBeenCalledWith('/(modals)/paywall');
    await low.unmount();

    mockChat({ isPremium: true });
    await renderWithProviders(<ChatScreen />);
    expect(screen.queryByText(/messages this week/)).toBeNull();
  });

  it('sends the typed message and clears the field', async () => {
    const chat = mockChat();
    await renderWithProviders(<ChatScreen />);
    expect(button('Send message').props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.changeText(screen.getByLabelText('Message'), '  Hello ');
    await fireEvent.press(button('Send message'));
    expect(chat.handleSend).toHaveBeenCalledWith([expect.objectContaining({ text: 'Hello' })]);
    expect(screen.getByLabelText('Message').props.value).toBe('');
  });

  it('keeps the medical notice on screen except while the keyboard needs the room', async () => {
    const listeners: Record<string, () => void> = {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, listener: () => void) => {
      listeners[event] = listener;
      return { remove: jest.fn() };
    }) as never);
    mockChat();
    await renderWithProviders(<ChatScreen />);
    await fireEvent.press(screen.getByRole('link', { name: /not medical advice/ }));
    expect(router.push).toHaveBeenCalledWith('/(modals)/legal?doc=disclaimer');

    await act(async () => listeners.keyboardWillShow());
    expect(screen.queryByRole('link', { name: /not medical advice/ })).toBeNull();
    await act(async () => listeners.keyboardWillHide());
    expect(screen.getByRole('link', { name: /not medical advice/ })).toBeTruthy();
  });

  describe('previous chats', () => {
    it('marks the open chat, switches to another and starts a new one', async () => {
      const chat = mockChat();
      await renderWithProviders(<ChatScreen />);
      await fireEvent.press(button('Open Previous Chats'));
      expect(button(/^Morning sickness, Today/).props.accessibilityState).toMatchObject({ selected: true });
      await fireEvent.press(button(/^Vitamins, /));
      expect(chat.setActiveChatId).toHaveBeenLastCalledWith('c2');
      expect(screen.queryByText('Previous Chats')).toBeNull();

      await fireEvent.press(button('Open Previous Chats'));
      await fireEvent.press(screen.getAllByRole('button', { name: 'Start New Chat' }).at(-1)!);
      expect(chat.setActiveChatId).toHaveBeenLastCalledWith(null);
    });

    async function deleteFirst() {
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
      await fireEvent.press(button('Open Previous Chats'));
      await fireEvent.press(button('Delete chat Morning sickness'));
      const actions = alert.mock.calls.at(-1)![2] as { text: string; onPress?: () => unknown }[];
      await act(async () => { await actions.find((action) => action.text === 'Delete')?.onPress?.(); });
      return alert;
    }

    it('deletes only after confirmation, and leaves the deleted chat', async () => {
      const chat = mockChat();
      await renderWithProviders(<ChatScreen />);
      await deleteFirst();
      expect(chat.deleteChat).toHaveBeenCalledWith('c1');
      expect(chat.setActiveChatId).toHaveBeenCalledWith(null);
    });

    it('says so, and stays in the chat, when it could not be deleted', async () => {
      const chat = mockChat({ deleteChat: jest.fn().mockRejectedValue(new Error('offline')) });
      await renderWithProviders(<ChatScreen />);
      const alert = await deleteFirst();
      expect(alert).toHaveBeenLastCalledWith('Not deleted', expect.any(String));
      expect(chat.setActiveChatId).not.toHaveBeenCalled();
    });

    it('offers a retry when the list could not be loaded', async () => {
      const chat = mockChat({ chats: [], isChatsError: true });
      await renderWithProviders(<ChatScreen />);
      await fireEvent.press(button('Open Previous Chats'));
      expect(screen.queryByText('No Previous Chats Yet')).toBeNull();
      await fireEvent.press(button('Try Again'));
      await waitFor(() => expect(chat.refetchChats).toHaveBeenCalled());
    });
  });
});
