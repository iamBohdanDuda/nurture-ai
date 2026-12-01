import React, { type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { chatService } from '../services/chatService';
import { useAuthStore } from '@/stores/authStore';
import { useChatMessages, useChats, useUserMemory, useSendMessage, useUpdateUserMemory, useDeleteChat } from './useChatMessages';
import { createTestQueryClient, renderHook, waitFor } from '../../../../test/testUtils';

jest.mock('../services/chatService', () => ({
  chatService: {
    getChats: jest.fn(),
    getMessages: jest.fn(),
    getUserMemory: jest.fn(),
    sendMessage: jest.fn(),
    updateUserMemory: jest.fn(),
    deleteChat: jest.fn(),
  },
}));

const getChats = chatService.getChats as jest.Mock;
const getMessages = chatService.getMessages as jest.Mock;
const getUserMemory = chatService.getUserMemory as jest.Mock;
const sendMessage = chatService.sendMessage as jest.Mock;
const updateUserMemory = chatService.updateUserMemory as jest.Mock;
const deleteChat = chatService.deleteChat as jest.Mock;

let queryClient: ReturnType<typeof createTestQueryClient>;

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

describe('useChatMessages', () => {
  beforeEach(() => {
    queryClient = createTestQueryClient();
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    getChats.mockReset().mockResolvedValue([]);
    getMessages.mockReset().mockResolvedValue([]);
    getUserMemory.mockReset().mockResolvedValue('');
    sendMessage.mockReset().mockResolvedValue({ id: 'msg-1' });
    updateUserMemory.mockReset().mockResolvedValue('notes');
    deleteChat.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    queryClient.clear();
  });

  it('loads the chat list for the signed-in user', async () => {
    useAuthStore.setState({ user: { id: 'user-1' } as never });
    const { result } = await renderHook(() => useChats(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getChats).toHaveBeenCalledWith('user-1');
  });

  it('falls back to a placeholder id when nobody is signed in', async () => {
    const { result } = await renderHook(() => useChats(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getChats).toHaveBeenCalledWith('current-user');
  });

  it('does not fetch messages until a chat is selected', async () => {
    const { result } = await renderHook(() => useChatMessages(null), { wrapper });

    expect(result.current.fetchStatus).toBe('idle');
    expect(getMessages).not.toHaveBeenCalled();
  });

  it('loads the messages of the selected chat with the requested limit', async () => {
    useAuthStore.setState({ user: { id: 'user-1' } as never });
    const { result } = await renderHook(() => useChatMessages('chat-1', 20), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getMessages).toHaveBeenCalledWith('user-1', 'chat-1', 20);
  });

  it('loads the stored memory notes', async () => {
    useAuthStore.setState({ user: { id: 'user-1' } as never });
    getUserMemory.mockResolvedValue('## Profile');
    const { result } = await renderHook(() => useUserMemory(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getUserMemory).toHaveBeenCalledWith('user-1');
    expect(result.current.data).toBe('## Profile');
  });

  it('sends a message as the signed-in user and refreshes the chat caches', async () => {
    useAuthStore.setState({ user: { id: 'user-1' } as never });
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
    const { result } = await renderHook(() => useSendMessage(), { wrapper });

    await result.current.mutateAsync({ chatId: 'chat-1', content: 'hello', provider: 'gemini', model: 'flash' });

    expect(sendMessage).toHaveBeenCalledWith('user-1', 'chat-1', 'hello', undefined, 'gemini', 'flash');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['chat', 'messages', 'user-1', 'chat-1', 0] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['chats', 'user-1'] });
  });

  it('also refreshes the memory cache when the assistant reports a memory change', async () => {
    useAuthStore.setState({ user: { id: 'user-1' } as never });
    sendMessage.mockResolvedValue({ id: 'msg-1', tool_call_hint: 'Updated memory notes' });
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
    const { result } = await renderHook(() => useSendMessage(), { wrapper });

    await result.current.mutateAsync({ chatId: 'chat-1', content: 'hello' });

    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['memory', 'user-1'] });
  });

  it('leaves the memory cache alone when the reply mentions no memory change', async () => {
    useAuthStore.setState({ user: { id: 'user-1' } as never });
    sendMessage.mockResolvedValue({ id: 'msg-1', tool_call_hint: 'Searched the web' });
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
    const { result } = await renderHook(() => useSendMessage(), { wrapper });

    await result.current.mutateAsync({ chatId: 'chat-1', content: 'hello' });

    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['memory', 'user-1'] });
  });

  it('saves the memory notes and refreshes the memory cache', async () => {
    useAuthStore.setState({ user: { id: 'user-1' } as never });
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
    const { result } = await renderHook(() => useUpdateUserMemory(), { wrapper });

    await result.current.mutateAsync('## Profile');

    expect(updateUserMemory).toHaveBeenCalledWith('user-1', '## Profile');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['memory', 'user-1'] });
  });

  it('deletes a chat and refreshes the chat list', async () => {
    useAuthStore.setState({ user: { id: 'user-1' } as never });
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
    const { result } = await renderHook(() => useDeleteChat(), { wrapper });

    await result.current.mutateAsync('chat-1');

    expect(deleteChat).toHaveBeenCalledWith('user-1', 'chat-1');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['chats', 'user-1'] });
  });
});
