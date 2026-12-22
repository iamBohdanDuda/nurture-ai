import React, { type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { useChat } from './useChat';
import { useChatMessages, useChats, useUserMemory, useSendMessage, useDeleteChat, useUpdateUserMemory } from './useChatMessages';
import { chatService } from '../services/chatService';
import { useChatStore } from '@/stores/chatStore';
import { useAuthStore } from '@/stores/authStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { type ChatMessage } from '@/types/database';
import { act, createTestQueryClient, renderHook } from '../../../../test/testUtils';

jest.mock('./useChatMessages');
jest.mock('../services/chatService', () => ({
  chatService: { createChat: jest.fn(), getUserMemory: jest.fn() },
}));

const sendMutation = { mutateAsync: jest.fn(), isPending: false };
const deleteMutation = { mutateAsync: jest.fn() };
const updateMemoryMutation = { mutateAsync: jest.fn(), isPending: false };

const useChatMessagesMock = useChatMessages as jest.Mock;
const useChatsMock = useChats as jest.Mock;
const useUserMemoryMock = useUserMemory as jest.Mock;
const useSendMessageMock = useSendMessage as jest.Mock;
const useDeleteChatMock = useDeleteChat as jest.Mock;
const useUpdateUserMemoryMock = useUpdateUserMemory as jest.Mock;
const createChat = chatService.createChat as jest.Mock;
const getUserMemory = chatService.getUserMemory as jest.Mock;

const aiReply = (content: string, toolCallHint: string | null = null): ChatMessage => ({
  id: 'ai-1', user_id: 'user-1', chat_id: 'chat-1', role: 'assistant', content,
  image_url: null, tool_call_hint: toolCallHint, created_at: '2026-01-01T00:00:00.000Z',
});

let queryClient: ReturnType<typeof createTestQueryClient>;

function wrapper({ children }: { children: ReactNode }) {
  return React.createElement(QueryClientProvider, { client: queryClient }, children);
}

describe('useChat', () => {
  beforeEach(() => {
    // Fake timers: handleSend schedules a 2s "allow DB sync" timer after every send.
    jest.useFakeTimers();
    queryClient = createTestQueryClient();
    useChatStore.setState(useChatStore.getInitialState(), true);
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    useSubscriptionStore.setState(useSubscriptionStore.getInitialState(), true);
    useAuthStore.setState({ user: { id: 'user-1' } as never });

    useChatMessagesMock.mockReturnValue({ data: undefined, isLoading: false });
    useChatsMock.mockReturnValue({ data: [] });
    useUserMemoryMock.mockReturnValue({ data: undefined });
    useSendMessageMock.mockReturnValue(sendMutation);
    useDeleteChatMock.mockReturnValue(deleteMutation);
    useUpdateUserMemoryMock.mockReturnValue(updateMemoryMutation);

    sendMutation.mutateAsync.mockReset();
    deleteMutation.mutateAsync.mockReset();
    updateMemoryMutation.mutateAsync.mockReset();
    createChat.mockReset();
    getUserMemory.mockReset();
    createChat.mockResolvedValue({
      id: 'chat-1', user_id: 'user-1', title: 'hello', created_at: '2026-01-01', updated_at: '2026-01-01',
    });
  });

  it('blocks a free-tier message that would exceed the weekly limit', async () => {
    useChatStore.setState({ weeklyMessageCount: 10, weeklyMessageLimit: 10 });
    const { result } = await renderHook(() => useChat(), { wrapper });

    let outcome: unknown;
    await act(async () => { outcome = await result.current.handleSend([{ _id: '1', text: 'hello', createdAt: new Date(), user: { _id: 'current-user' } }]); });

    expect(outcome).toEqual({ blocked: true });
    expect(sendMutation.mutateAsync).not.toHaveBeenCalled();
  });

  it('creates a chat, sends the message and shows the answer', async () => {
    sendMutation.mutateAsync.mockResolvedValue(aiReply('Hello, everything is fine.'));
    const { result } = await renderHook(() => useChat(), { wrapper });

    await act(async () => { await result.current.handleSend([{ _id: '1', text: 'hello', createdAt: new Date(), user: { _id: 'current-user' } }]); });

    expect(createChat).toHaveBeenCalledWith('user-1', 'hello...');
    expect(sendMutation.mutateAsync).toHaveBeenCalledWith({
      chatId: 'chat-1', content: 'hello', imageUrl: undefined,
    });
    expect(useChatStore.getState().weeklyMessageCount).toBe(1);
    expect(result.current.messages[0].text).toBe('Hello, everything is fine.');
    expect(result.current.messages[1].text).toBe('hello');
  });

  it('reuses the active chat instead of creating a second one', async () => {
    useChatStore.setState({ activeChatId: 'chat-existing' });
    sendMutation.mutateAsync.mockResolvedValue(aiReply('ok'));
    const { result } = await renderHook(() => useChat(), { wrapper });

    await act(async () => { await result.current.handleSend([{ _id: '1', text: 'hello', createdAt: new Date(), user: { _id: 'current-user' } }]); });

    expect(createChat).not.toHaveBeenCalled();
    expect(sendMutation.mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ chatId: 'chat-existing' }));
  });

  it('shows a friendly message when the free limit is reached on the server', async () => {
    useChatStore.setState({ weeklyMessageCount: 3 });
    sendMutation.mutateAsync.mockRejectedValue(new Error('free_limit_reached'));
    const { result } = await renderHook(() => useChat(), { wrapper });

    await act(async () => { await result.current.handleSend([{ _id: '1', text: 'hello', createdAt: new Date(), user: { _id: 'current-user' } }]); });

    expect(result.current.messages[0].text).toMatch(/free messages/i);
    // A failed send must not burn a free message.
    expect(useChatStore.getState().weeklyMessageCount).toBe(3);
  });

  it('shows a generic apology when the send fails for another reason', async () => {
    sendMutation.mutateAsync.mockRejectedValue(new Error('network down'));
    const { result } = await renderHook(() => useChat(), { wrapper });

    await act(async () => { await result.current.handleSend([{ _id: '1', text: 'hello', createdAt: new Date(), user: { _id: 'current-user' } }]); });

    expect(result.current.messages[0].text).toMatch(/couldn't process your message/i);
  });

  it('refreshes the stored memory when the assistant reports a memory change', async () => {
    sendMutation.mutateAsync.mockResolvedValue(aiReply('Noted', 'Updated memory notes'));
    getUserMemory.mockResolvedValue('## Profile\n- Due date 2027-03-01');
    const { result } = await renderHook(() => useChat(), { wrapper });

    await act(async () => { await result.current.handleSend([{ _id: '1', text: 'my due date is 2027-03-01', createdAt: new Date(), user: { _id: 'current-user' } }]); });

    expect(getUserMemory).toHaveBeenCalledWith('user-1');
    expect(useChatStore.getState().userMemoryMd).toContain('Due date 2027-03-01');
  });

  it('offers suggestions only while the chat is empty', async () => {
    useChatMessagesMock.mockReturnValue({ data: undefined, isLoading: true });
    const { result } = await renderHook(() => useChat(), { wrapper });
    expect(result.current.showSuggestions).toBe(false);

    useChatMessagesMock.mockReturnValue({ data: [], isLoading: false });
    const { result: empty } = await renderHook(() => useChat(), { wrapper });
    expect(empty.current.showSuggestions).toBe(true);
  });

  afterEach(() => {
    queryClient.clear();
    jest.clearAllTimers();
    jest.useRealTimers();
  });
});
