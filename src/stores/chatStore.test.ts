import AsyncStorage from '@react-native-async-storage/async-storage';
import { FREE_MESSAGE_LIMIT, STORAGE_KEYS } from '@/core/constants';
import { type ChatMessageUI } from '@/types/common';
import { useChatStore } from './chatStore';

const NOW = new Date(2026, 5, 10, 12);
const message = (id: string): ChatMessageUI => ({
  _id: id, text: `Message ${id}`, createdAt: NOW, user: { _id: 'user-1' },
});
const flushPersistence = async () => {
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
};

describe('chatStore', () => {
  beforeEach(async () => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    useChatStore.setState(useChatStore.getInitialState(), true);
    await AsyncStorage.clear();
  });

  it('prepends, replaces, and clears messages without clearing other chat state', () => {
    useChatStore.getState().addMessage(message('old'));
    useChatStore.getState().addMessage(message('new'));
    expect(useChatStore.getState().messages.map((item) => item._id)).toEqual(['new', 'old']);
    useChatStore.getState().setMessages([message('replacement')]);
    useChatStore.getState().setStreaming(true);
    useChatStore.getState().setActiveChatId('chat-1');
    useChatStore.getState().clearMessages();
    expect(useChatStore.getState()).toMatchObject({ messages: [], isStreaming: true, activeChatId: 'chat-1' });
  });

  it('enforces the free weekly allowance and resets it explicitly', () => {
    useChatStore.setState({ weekStartTimestamp: new Date(2026, 5, 8).getTime() });
    for (let count = 1; count <= FREE_MESSAGE_LIMIT; count += 1) {
      expect(useChatStore.getState().canSendMessage()).toBe(true);
      useChatStore.getState().incrementMessageCount();
      expect(useChatStore.getState().weeklyMessageCount).toBe(count);
    }
    expect(useChatStore.getState().canSendMessage()).toBe(false);
    useChatStore.getState().resetWeeklyCount();
    expect(useChatStore.getState()).toMatchObject({
      weeklyMessageCount: 0, weekStartTimestamp: new Date(2026, 5, 8).getTime(),
    });
  });

  it('renews the allowance on Monday and resets a stale counter on its first increment', () => {
    useChatStore.setState({
      weeklyMessageCount: FREE_MESSAGE_LIMIT, weekStartTimestamp: new Date(2026, 5, 8).getTime(),
    });
    jest.setSystemTime(new Date(2026, 5, 15, 9));
    expect(useChatStore.getState().canSendMessage()).toBe(true);
    useChatStore.getState().incrementMessageCount();
    expect(useChatStore.getState()).toMatchObject({
      weeklyMessageCount: 1, weekStartTimestamp: new Date(2026, 5, 15).getTime(),
    });
  });

  it('uses Monday as the start of the week even when reset on Sunday', () => {
    jest.setSystemTime(new Date(2026, 5, 14, 23, 59));
    useChatStore.setState({ weeklyMessageCount: 7 });
    useChatStore.getState().resetWeeklyCount();
    expect(useChatStore.getState().weekStartTimestamp).toBe(new Date(2026, 5, 8).getTime());
  });

  it.each([
    ['groq' as const, undefined, 'openai/gpt-oss-120b'],
    ['openai' as const, undefined, 'gpt-4o-mini'],
    ['gemini' as const, undefined, 'gemini-3.1-flash-lite'],
    ['groq' as const, 'custom-model', 'custom-model'],
  ])('selects provider %s with the expected model', (provider, model, expectedModel) => {
    useChatStore.getState().setSelectedProvider(provider, model);
    expect(useChatStore.getState()).toMatchObject({ selectedProvider: provider, selectedModel: expectedModel });
  });

  it('persists quotas and preferences but not transient messages or streaming state', async () => {
    useChatStore.getState().addMessage(message('private'));
    useChatStore.getState().setStreaming(true);
    useChatStore.getState().setUserMemory('Private health notes');
    useChatStore.getState().setActiveChatId('chat-private');
    useChatStore.getState().incrementMessageCount();
    await flushPersistence();
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.CHAT);
    expect(raw).not.toContain('Message private');
    expect(raw).not.toContain('isStreaming');
    expect(JSON.parse(raw!).state).toMatchObject({
      weeklyMessageCount: 1, userMemoryMd: 'Private health notes',
      selectedProvider: 'gemini', activeChatId: 'chat-private',
    });
  });

  it('migrates persisted retired providers and models during rehydration', async () => {
    await AsyncStorage.setItem(STORAGE_KEYS.CHAT, JSON.stringify({
      state: { selectedProvider: 'openai', selectedModel: 'gpt-4o-mini' }, version: 0,
    }));
    await useChatStore.persist.rehydrate();
    await flushPersistence();
    expect(useChatStore.getState()).toMatchObject({
      selectedProvider: 'groq', selectedModel: 'openai/gpt-oss-120b',
    });
    await AsyncStorage.setItem(STORAGE_KEYS.CHAT, JSON.stringify({
      state: { selectedProvider: 'gemini', selectedModel: 'gemini-2.5-pro' }, version: 0,
    }));
    await useChatStore.persist.rehydrate();
    await flushPersistence();
    expect(useChatStore.getState()).toMatchObject({
      selectedProvider: 'gemini', selectedModel: 'gemini-3.1-flash-lite',
    });
  });
});
