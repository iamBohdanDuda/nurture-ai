import React, { type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { useChat } from './useChat';
import { useChatMessages, useChats, useUserMemory, useSendMessage, useDeleteChat, useUpdateUserMemory } from './useChatMessages';
import { chatService } from '../services/chatService';
import { useChatStore } from '@/stores/chatStore';
import { useAuthStore } from '@/stores/authStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { trackingService } from '@/features/tracking/services/trackingService';
import { type ChatMessage, type HealthLogProposal } from '@/types/database';
import { act, createTestQueryClient, renderHook } from '../../../../test/testUtils';

jest.mock('./useChatMessages');
jest.mock('../services/chatService', () => ({
  chatService: {
    createChat: jest.fn(),
    getUserMemory: jest.fn(),
    getWeeklyMessages: jest.fn(),
    regenerateMessage: jest.fn(),
    resolveHealthLogProposal: jest.fn(),
  },
}));
jest.mock('@/features/tracking/services/trackingService', () => ({
  trackingService: { logGlucose: jest.fn(), logBloodPressure: jest.fn() },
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
const getWeeklyMessages = chatService.getWeeklyMessages as jest.Mock;
const regenerateMessage = chatService.regenerateMessage as jest.Mock;
const resolveProposal = chatService.resolveHealthLogProposal as jest.Mock;
const logGlucose = trackingService.logGlucose as jest.Mock;
const logBloodPressure = trackingService.logBloodPressure as jest.Mock;

const glucoseProposal: HealthLogProposal = {
  id: 'proposal-1', user_id: 'user-1', chat_id: 'chat-1', message_id: 'ai-1',
  kind: 'glucose', payload: { value_mgdl: 98, context: 'fasting' },
  status: 'pending', created_at: '2026-01-01T00:00:00.000Z', resolved_at: null,
};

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
    useTrackingStore.setState(useTrackingStore.getInitialState(), true);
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
    getWeeklyMessages.mockReset();
    regenerateMessage.mockReset();
    resolveProposal.mockReset();
    logGlucose.mockReset();
    logBloodPressure.mockReset();
    getWeeklyMessages.mockResolvedValue(0);
    resolveProposal.mockResolvedValue(undefined);
    createChat.mockResolvedValue({
      id: 'chat-1', user_id: 'user-1', title: 'hello', created_at: '2026-01-01', updated_at: '2026-01-01',
    });
  });

  it('blocks a free-tier message that would exceed the weekly limit', async () => {
    getWeeklyMessages.mockResolvedValue(10);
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
      chatId: 'chat-1', content: 'hello', imageBase64: undefined,
    });
    expect(useChatStore.getState().weeklyMessageCount).toBe(1);
    expect(result.current.messages[0].text).toBe('Hello, everything is fine.');
    expect(result.current.messages[1].text).toBe('hello');
  });

  it('sends an image-only message with a placeholder and titles the chat from it', async () => {
    sendMutation.mutateAsync.mockResolvedValue(aiReply('I can see the reading.'));
    const { result } = await renderHook(() => useChat(), { wrapper });

    await act(async () => {
      await result.current.handleSend([{
        _id: '1', text: '', createdAt: new Date(), user: { _id: 'current-user' }, imageBase64: 'base64-image',
      }]);
    });

    expect(createChat).toHaveBeenCalledWith('user-1', 'Photo chat');
    expect(sendMutation.mutateAsync).toHaveBeenCalledWith({
      chatId: 'chat-1', content: '', imageBase64: 'base64-image',
    });
    expect(result.current.messages[1].text).toBe('[Image]');
  });

  it('maps AI proposals and confirms a glucose reading into the tracking log', async () => {
    useChatStore.setState({ activeChatId: 'chat-1' });
    sendMutation.mutateAsync.mockResolvedValue({ ...aiReply('Please review.'), proposedLogs: [glucoseProposal] });
    const log = {
      id: 'glucose-1', user_id: 'user-1', value_mgdl: 98, measurement_context: 'fasting',
      logged_at: '2026-01-01T00:00:00.000Z',
    };
    logGlucose.mockResolvedValue(log);
    const { result } = await renderHook(() => useChat(), { wrapper });

    await act(async () => {
      await result.current.handleSend([{ _id: '1', text: 'My glucose is 98', createdAt: new Date(), user: { _id: 'current-user' } }]);
    });
    expect(result.current.messages[0].proposedLogs).toEqual([glucoseProposal]);

    await act(async () => { await result.current.handleConfirmProposals([glucoseProposal]); });

    expect(logGlucose).toHaveBeenCalledWith('user-1', 98, 'fasting', expect.any(Number), {
      id: 'proposal-1',
      loggedAt: glucoseProposal.created_at,
    });
    expect(useTrackingStore.getState().glucoseLogs).toEqual([log]);
    expect(resolveProposal).toHaveBeenCalledWith('user-1', 'proposal-1', 'confirmed');
    expect(result.current.messages[0].proposedLogs?.[0].status).toBe('confirmed');
  });

  it('confirms multiple scanned readings in one action using the scanned date', async () => {
    const datedGlucose: HealthLogProposal = {
      ...glucoseProposal,
      payload: { value_mgdl: 98, context: 'fasting', logged_at: '2026-12-20T17:00:00.000Z' },
    };
    const datedBp: HealthLogProposal = {
      ...glucoseProposal,
      id: 'proposal-2',
      kind: 'blood_pressure',
      payload: { systolic_mmhg: 120, diastolic_mmhg: 80, logged_at: '2026-12-20T17:00:00.000Z' },
    };
    logGlucose.mockResolvedValue({
      id: 'glucose-1', user_id: 'user-1', value_mgdl: 98, measurement_context: 'fasting',
      logged_at: '2026-12-20T17:00:00.000Z',
    });
    logBloodPressure.mockResolvedValue({
      id: 'bp-1', user_id: 'user-1', systolic_mmhg: 120, diastolic_mmhg: 80, pulse_bpm: null,
      logged_at: '2026-12-20T17:00:00.000Z',
    });
    const { result } = await renderHook(() => useChat(), { wrapper });

    await act(async () => { await result.current.handleConfirmProposals([datedGlucose, datedBp]); });

    expect(logGlucose).toHaveBeenCalledWith('user-1', 98, 'fasting', expect.any(Number), {
      id: 'proposal-1',
      loggedAt: '2026-12-20T17:00:00.000Z',
    });
    expect(logBloodPressure).toHaveBeenCalledWith('user-1', 120, 80, expect.any(Number), {
      id: 'proposal-2',
      pulseBpm: null,
      loggedAt: '2026-12-20T17:00:00.000Z',
    });
    expect(resolveProposal).toHaveBeenCalledWith('user-1', 'proposal-1', 'confirmed');
    expect(resolveProposal).toHaveBeenCalledWith('user-1', 'proposal-2', 'confirmed');
  });

  it('saves the same row again, not a second one, when confirming has to be retried', async () => {
    logGlucose.mockResolvedValue({ id: 'proposal-1', value_mgdl: 98, logged_at: glucoseProposal.created_at });
    resolveProposal.mockRejectedValueOnce(new Error('offline'));
    const { result } = await renderHook(() => useChat(), { wrapper });

    await act(async () => {
      await expect(result.current.handleConfirmProposals([glucoseProposal])).rejects.toThrow('offline');
    });
    await act(async () => { await result.current.handleConfirmProposals([glucoseProposal]); });

    expect(logGlucose).toHaveBeenCalledTimes(2);
    expect(logGlucose.mock.calls[1]).toEqual(logGlucose.mock.calls[0]);
    expect(useTrackingStore.getState().glucoseLogs).toHaveLength(1);
  });

  it('does not show a late reply in the chat opened meanwhile', async () => {
    useChatStore.setState({ activeChatId: 'chat-1' });
    let answer: (reply: ChatMessage) => void = () => {};
    sendMutation.mutateAsync.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
    const { result } = await renderHook(() => useChat(), { wrapper });
    const ask = (text: string) => result.current.handleSend([{ _id: '1', text, createdAt: new Date(), user: { _id: 'current-user' } }]);

    let first: Promise<unknown> = Promise.resolve();
    await act(async () => { first = ask('first question'); });
    await act(async () => { result.current.setActiveChatId(null); });
    expect(result.current.messages).toEqual([]);
    expect(result.current.isStreaming).toBe(false);

    await act(async () => { answer(aiReply('late answer')); await first; });
    expect(result.current.messages).toEqual([]);
    expect(useChatStore.getState().activeChatId).toBeNull();
    expect(useChatStore.getState().weeklyMessageCount).toBe(1);

    sendMutation.mutateAsync.mockResolvedValue(aiReply('new answer'));
    await act(async () => { await ask('second question'); });
    expect(result.current.messages.map((message) => message.text)).toEqual(['new answer', 'second question']);
  });

  it('dismisses a proposed reading without logging it', async () => {
    const { result } = await renderHook(() => useChat(), { wrapper });

    await act(async () => { await result.current.handleDismissProposals([glucoseProposal]); });

    expect(logGlucose).not.toHaveBeenCalled();
    expect(resolveProposal).toHaveBeenCalledWith('user-1', 'proposal-1', 'dismissed');
  });

  it('reuses the active chat instead of creating a second one', async () => {
    useChatStore.setState({ activeChatId: 'chat-existing' });
    sendMutation.mutateAsync.mockResolvedValue(aiReply('ok'));
    const { result } = await renderHook(() => useChat(), { wrapper });

    await act(async () => { await result.current.handleSend([{ _id: '1', text: 'hello', createdAt: new Date(), user: { _id: 'current-user' } }]); });

    expect(createChat).not.toHaveBeenCalled();
    expect(sendMutation.mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ chatId: 'chat-existing' }));
  });

  it('syncs the weekly message count from the server on mount for free users', async () => {
    getWeeklyMessages.mockResolvedValue(6);
    await renderHook(() => useChat(), { wrapper });

    expect(getWeeklyMessages).toHaveBeenCalledTimes(1);
    expect(useChatStore.getState().weeklyMessageCount).toBe(6);
  });

  it('shows a friendly message and syncs the counter when the free limit is reached on the server', async () => {
    getWeeklyMessages.mockResolvedValue(6);
    sendMutation.mutateAsync.mockRejectedValue(new Error('free_limit_reached'));
    const { result } = await renderHook(() => useChat(), { wrapper });

    await act(async () => { await result.current.handleSend([{ _id: '1', text: 'hello', createdAt: new Date(), user: { _id: 'current-user' } }]); });

    expect(result.current.messages[0].text).toMatch(/free messages/i);
    expect(useChatStore.getState().weeklyMessageCount).toBe(10);
  });

  it('handles free_limit_reached when regenerating a message', async () => {
    useChatStore.setState({ activeChatId: 'chat-existing', weeklyMessageCount: 6 });
    getWeeklyMessages.mockResolvedValue(6);
    regenerateMessage.mockRejectedValue(new Error('free_limit_reached'));
    const { result } = await renderHook(() => useChat(), { wrapper });

    await act(async () => { await result.current.handleRegenerate('hello again'); });

    expect(result.current.messages[0].text).toMatch(/free messages/i);
    expect(useChatStore.getState().weeklyMessageCount).toBe(10);
  });

  it('shows a generic apology without burning a free message when the send fails for another reason', async () => {
    getWeeklyMessages.mockResolvedValue(3);
    sendMutation.mutateAsync.mockRejectedValue(new Error('network down'));
    const { result } = await renderHook(() => useChat(), { wrapper });

    await act(async () => { await result.current.handleSend([{ _id: '1', text: 'hello', createdAt: new Date(), user: { _id: 'current-user' } }]); });

    expect(result.current.messages[0].text).toMatch(/couldn't process your message/i);
    expect(useChatStore.getState().weeklyMessageCount).toBe(3);
  });

  it('refreshes the stored memory when the assistant reports a memory change', async () => {
    sendMutation.mutateAsync.mockResolvedValue(aiReply('Noted', 'Updated memory notes'));
    getUserMemory.mockResolvedValue('## Profile\n- Due date 2027-03-01');
    const { result } = await renderHook(() => useChat(), { wrapper });

    await act(async () => { await result.current.handleSend([{ _id: '1', text: 'my due date is 2027-03-01', createdAt: new Date(), user: { _id: 'current-user' } }]); });

    expect(getUserMemory).toHaveBeenCalledWith('user-1');
    expect(useChatStore.getState().userMemoryMd).toContain('Due date 2027-03-01');
  });

  it('tells a loading chat from an empty one, so the screen greets only in the empty one', async () => {
    useChatMessagesMock.mockReturnValue({ data: undefined, isLoading: true });
    const { result } = await renderHook(() => useChat(), { wrapper });
    expect(result.current).toMatchObject({ isLoadingHistory: true, messages: [] });

    useChatMessagesMock.mockReturnValue({ data: [], isLoading: false });
    const { result: empty } = await renderHook(() => useChat(), { wrapper });
    expect(empty.current).toMatchObject({ isLoadingHistory: false, messages: [] });
  });

  afterEach(() => {
    queryClient.clear();
    jest.clearAllTimers();
    jest.useRealTimers();
  });
});
