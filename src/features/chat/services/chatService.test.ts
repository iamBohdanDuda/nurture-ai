import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase, invokeFunction } from '@/config/supabase';
import { chatService } from './chatService';
import { trackingService } from '@/features/tracking/services/trackingService';
import { type ChatMessage, type ChatSession } from '@/types/database';

jest.mock('@/config/supabase', () => ({
  supabase: { from: jest.fn() },
  invokeFunction: jest.fn(),
}));

jest.mock('@/features/tracking/services/trackingService', () => ({
  trackingService: { getAggregatedAIContext: jest.fn() },
}));

const from = supabase.from as jest.Mock;
const invoke = invokeFunction as jest.Mock;
const getAggregatedAIContext = trackingService.getAggregatedAIContext as jest.Mock;

/** A thenable query chain so every builder call can be awaited like the real client. */
function table(result: { data?: unknown; error?: unknown }, singleResult = result) {
  const chain: Record<string, unknown> = {};
  chain.then = (onFulfilled: unknown, onRejected: unknown) =>
    Promise.resolve(result).then(onFulfilled as never, onRejected as never);
  for (const method of ['select', 'eq', 'in', 'order', 'range', 'insert', 'upsert', 'delete', 'update']) {
    chain[method] = jest.fn(() => chain);
  }
  chain.single = jest.fn(() => Promise.resolve(singleResult));
  chain.maybeSingle = jest.fn(() => Promise.resolve(singleResult));
  return chain;
}

const chat = (id: string, createdAt: string, title = 'New Chat'): ChatSession => ({
  id, user_id: 'user-1', title, created_at: createdAt, updated_at: createdAt,
});

const message = (id: string, createdAt: string, role: 'user' | 'assistant', content: string): ChatMessage => ({
  id, user_id: 'user-1', chat_id: 'chat-1', role, content, image_url: null,
  tool_call_hint: null, created_at: createdAt,
});

describe('chatService', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    getAggregatedAIContext.mockResolvedValue({ water: 1000 });
    from.mockImplementation(() => table({ data: null, error: null }));
  });

  describe('local storage', () => {
    it('stores, updates and deletes local chats', async () => {
      await chatService.saveLocalChat('user-1', chat('chat-1', '2026-01-01T00:00:00.000Z'));
      await chatService.saveLocalChat('user-1', chat('chat-2', '2026-01-02T00:00:00.000Z'));
      expect(await chatService.getLocalChats('user-1')).toHaveLength(2);

      await chatService.saveLocalChat('user-1', chat('chat-1', '2026-01-01T00:00:00.000Z', 'Updated title'));
      const chats = await chatService.getLocalChats('user-1');
      expect(chats).toHaveLength(2);
      expect(chats.find((c) => c.id === 'chat-1')?.title).toBe('Updated title');

      await chatService.deleteLocalChat('user-1', 'chat-1');
      expect((await chatService.getLocalChats('user-1')).map((c) => c.id)).toEqual(['chat-2']);
    });

    it('keeps a user’s chats separate from another user’s', async () => {
      await chatService.saveLocalChat('user-1', chat('chat-1', '2026-01-01T00:00:00.000Z'));
      expect(await chatService.getLocalChats('user-2')).toEqual([]);
    });

    it('returns no chats when the stored cache is corrupt', async () => {
      await AsyncStorage.setItem('nurtureai-local-chats-list_user-1', 'not json');
      expect(await chatService.getLocalChats('user-1')).toEqual([]);
    });

    it('stores messages newest first and replaces a message with the same id', async () => {
      await chatService.saveLocalMessage('chat-1', message('m-1', '2026-01-01T00:00:00.000Z', 'user', 'hi'));
      await chatService.saveLocalMessage('chat-1', message('m-2', '2026-01-02T00:00:00.000Z', 'assistant', 'hello'));
      await chatService.saveLocalMessage('chat-1', message('m-2', '2026-01-02T00:00:00.000Z', 'assistant', 'hello there'));

      const messages = await chatService.getLocalMessages('chat-1');
      expect(messages).toHaveLength(2);
      expect(messages[0].id).toBe('m-2');
      expect(messages[0].content).toBe('hello there');
    });
  });

  describe('getChats', () => {
    it('merges local and remote chats, preferring the remote copy, newest first', async () => {
      await chatService.saveLocalChat('user-1', chat('chat-local', '2026-01-01T00:00:00.000Z', 'Local title'));
      await chatService.saveLocalChat('user-1', chat('chat-remote', '2026-01-03T00:00:00.000Z'));
      from.mockImplementation(() => table({
        data: [chat('chat-remote', '2026-01-03T00:00:00.000Z', 'Remote title'), chat('chat-old', '2026-01-02T00:00:00.000Z')],
        error: null,
      }));

      const chats = await chatService.getChats('user-1');

      expect(chats.map((c) => c.id)).toEqual(['chat-remote', 'chat-old', 'chat-local']);
      expect(chats[0].title).toBe('Remote title');
    });

    it('keeps the local chats when the remote lookup fails', async () => {
      await chatService.saveLocalChat('user-1', chat('chat-local', '2026-01-01T00:00:00.000Z'));
      from.mockImplementation(() => { throw new Error('offline'); });

      const chats = await chatService.getChats('user-1');

      expect(chats.map((c) => c.id)).toEqual(['chat-local']);
    });
  });

  describe('createChat', () => {
    it('creates the chat on the server and caches it locally', async () => {
      const created = chat('chat-new', '2026-01-01T00:00:00.000Z', 'First question');
      from.mockImplementation(() => table({ data: created, error: null }));

      const result = await chatService.createChat('user-1', 'First question');

      expect(result).toEqual(created);
      expect(await chatService.getLocalChats('user-1')).toHaveLength(1);
    });

    it('throws instead of caching a chat that only exists on the device', async () => {
      from.mockImplementation(() => table({ data: null, error: { message: 'insert failed' } }));

      await expect(chatService.createChat('user-1', 'First question')).rejects.toEqual({ message: 'insert failed' });
      expect(await chatService.getLocalChats('user-1')).toEqual([]);
    });
  });

  describe('deleteChat', () => {
    it('removes the chat and its messages locally and on the server', async () => {
      await chatService.saveLocalChat('user-1', chat('chat-1', '2026-01-01T00:00:00.000Z'));
      await chatService.saveLocalMessage('chat-1', message('m-1', '2026-01-01T00:00:00.000Z', 'user', 'hi'));

      await chatService.deleteChat('user-1', 'chat-1');

      expect(await chatService.getLocalChats('user-1')).toEqual([]);
      expect(await chatService.getLocalMessages('chat-1')).toEqual([]);
      expect(from).toHaveBeenCalledWith('chats');
    });
  });

  describe('getMessages', () => {
    it('returns nothing without a chat id', async () => {
      expect(await chatService.getMessages('user-1', null)).toEqual([]);
    });

    it('merges local and remote messages by id, newest first', async () => {
      await chatService.saveLocalMessage('chat-1', message('m-1', '2026-01-01T00:00:00.000Z', 'user', 'local copy'));
      from.mockImplementation(() => table({
        data: [message('m-2', '2026-01-02T00:00:00.000Z', 'assistant', 'remote copy')],
        error: null,
      }));

      const messages = await chatService.getMessages('user-1', 'chat-1');

      expect(messages.map((m) => m.id)).toEqual(['m-2', 'm-1']);
    });

    it('attaches stored proposals to their chat message', async () => {
      const assistantRow = message(
        '20000000-0000-4000-8000-00000000000d',
        '2026-01-02T00:00:00.000Z',
        'assistant',
        'Please review.'
      );
      const proposal = {
        id: 'proposal-1', user_id: 'user-1', chat_id: 'chat-1', message_id: assistantRow.id,
        kind: 'blood_pressure', payload: { systolic_mmhg: 120, diastolic_mmhg: 80 },
        status: 'pending', created_at: '2026-01-02T00:00:00.000Z', resolved_at: null,
      };
      from.mockImplementation((name: string) => {
        if (name === 'chat_history') return table({ data: [assistantRow], error: null });
        if (name === 'health_log_proposals') return table({ data: [proposal], error: null });
        return table({ data: null, error: null });
      });

      const messages = await chatService.getMessages('user-1', 'chat-1');

      expect(messages[0].proposedLogs).toEqual([proposal]);
    });
  });

  describe('sendMessage', () => {
    it('persists the user message, calls the edge function and returns the saved answer', async () => {
      from.mockImplementation((name: string) => {
        if (name === 'chat_history') return table({ data: null, error: null });
        return table({ data: null, error: null });
      });
      invoke.mockResolvedValue({ reply: 'Everything looks fine.', tool_call_hint: null });

      const result = await chatService.sendMessage('user-1', 'chat-1', 'Is this safe?');

      expect(result.role).toBe('assistant');
      expect(result.content).toBe('Everything looks fine.');
      const payload = invoke.mock.calls[0][1];
      expect(invoke.mock.calls[0][0]).toBe('chat-orchestrator');
      expect(payload.provider).toBeUndefined();
      expect(payload.model).toBeUndefined();
      expect(payload.health_context).toEqual({ water: 1000 });
      expect(payload.messages.at(-1)).toEqual({ role: 'user', content: 'Is this safe?' });

      const stored = await chatService.getLocalMessages('chat-1');
      expect(stored.map((m) => m.role)).toEqual(['assistant', 'user']);
    });

    it('titles a new chat after the first message and keeps an existing title', async () => {
      invoke.mockResolvedValue({ reply: 'ok', tool_call_hint: null });
      await chatService.sendMessage('user-1', 'chat-1', 'First question about sleep');
      let chats = await chatService.getLocalChats('user-1');
      expect(chats[0].title).toBe('First question about sleep');

      await chatService.sendMessage('user-1', 'chat-1', 'Follow-up question');
      chats = await chatService.getLocalChats('user-1');
      expect(chats[0].title).toBe('First question about sleep');
    });

    it('keeps the failed edge call out of the chat history', async () => {
      invoke.mockRejectedValue(new Error('Too many requests'));

      await expect(chatService.sendMessage('user-1', 'chat-1', 'Hello')).rejects.toThrow('Too many requests');

      const stored = await chatService.getLocalMessages('chat-1');
      expect(stored.filter((m) => m.role === 'assistant')).toHaveLength(0);
    });

    it('sends images transiently and stores only an [Image] marker', async () => {
      invoke.mockResolvedValue({ reply: 'ok', tool_call_hint: null });

      await chatService.sendMessage('user-1', 'chat-1', '', 'base64-image');

      const payload = invoke.mock.calls[0][1];
      expect(payload.image_base64).toBe('base64-image');
      expect(payload.messages.at(-1)).toEqual({ role: 'user', content: '' });
      const stored = await chatService.getLocalMessages('chat-1');
      const storedUser = stored.find((m) => m.role === 'user');
      expect(storedUser?.content).toBe('[Image]');
      expect(storedUser?.image_url).toBeNull();
      expect((await chatService.getLocalChats('user-1'))[0].title).toBe('Photo chat');
    });

    it('persists AI-proposed readings against the saved assistant message', async () => {
      const assistantRow = message(
        '20000000-0000-4000-8000-00000000000c',
        '2026-01-02T00:00:00.000Z',
        'assistant',
        'Please review.'
      );
      const proposalRow = {
        id: 'proposal-1', user_id: 'user-1', chat_id: 'chat-1', message_id: assistantRow.id,
        kind: 'glucose', payload: { value_mgdl: 98, context: 'fasting' },
        status: 'pending', created_at: '2026-01-02T00:00:00.000Z', resolved_at: null,
      };
      let historyInserts = 0;
      let proposalInsert: unknown[] | undefined;
      from.mockImplementation((name: string) => {
        if (name === 'chat_history') {
          const chain = table({ data: null, error: null });
          chain.insert = jest.fn(() => {
            historyInserts++;
            return table(
              { data: null, error: null },
              historyInserts === 1 ? { data: null, error: null } : { data: assistantRow, error: null }
            );
          });
          return chain;
        }
        if (name === 'health_log_proposals') {
          const chain = table({ data: [proposalRow], error: null });
          chain.insert = jest.fn((...args: unknown[]) => {
            proposalInsert = args;
            return chain;
          });
          return chain;
        }
        return table({ data: null, error: null });
      });
      invoke.mockResolvedValue({
        reply: 'Please review.',
        tool_call_hint: null,
        proposed_logs: [{ kind: 'glucose', payload: { value_mgdl: 98, context: 'fasting' } }],
      });

      const result = await chatService.sendMessage('user-1', 'chat-1', 'My glucose is 98');

      expect(result.proposedLogs).toEqual([proposalRow]);
      expect(proposalInsert).toEqual([[
        {
          user_id: 'user-1',
          chat_id: 'chat-1',
          message_id: assistantRow.id,
          kind: 'glucose',
          payload: { value_mgdl: 98, context: 'fasting' },
        },
      ]]);
    });
  });

  describe('memory', () => {
    it('prefers the remote memory and caches it locally', async () => {
      from.mockImplementation(() => table({ data: { markdown_summary: '## Profile\n- Due date 2027-03-01' }, error: null }));

      const memory = await chatService.getUserMemory('user-1');

      expect(memory).toContain('Due date 2027-03-01');
      expect(await AsyncStorage.getItem('nurtureai-local-user-memory-user-1')).toContain('Due date 2027-03-01');
    });

    it('falls back to the local memory when the remote lookup fails', async () => {
      await AsyncStorage.setItem('nurtureai-local-user-memory-user-1', 'local notes');
      from.mockImplementation(() => { throw new Error('offline'); });

      expect(await chatService.getUserMemory('user-1')).toBe('local notes');
    });

    it('returns a placeholder when there is no memory at all', async () => {
      expect(await chatService.getUserMemory('user-1')).toBe('No notes recorded yet.');
    });

    it('trims and stores manual memory edits locally and remotely', async () => {
      const memory = await chatService.updateUserMemory('user-1', '  Allergic to penicillin  ');

      expect(memory).toBe('Allergic to penicillin');
      expect(await AsyncStorage.getItem('nurtureai-local-user-memory-user-1')).toBe('Allergic to penicillin');
      expect(from).toHaveBeenCalledWith('user_memory');
    });
  });

  describe('when the server cannot be reached', () => {
    const failed = { data: null, error: new Error('offline') };
    beforeEach(() => from.mockImplementation(() => table(failed)));

    it('does not pass a failed load off as "no chats", "no messages" or "no notes"', async () => {
      await expect(chatService.getChats('user-1')).rejects.toThrow('offline');
      await expect(chatService.getMessages('user-1', 'chat-1')).rejects.toThrow('offline');
      await expect(chatService.getUserMemory('user-1')).rejects.toThrow('offline');
    });

    it('does not say the notes were saved', async () => {
      await AsyncStorage.setItem('nurtureai-local-user-memory-user-1', 'old notes');
      await expect(chatService.updateUserMemory('user-1', 'new notes')).rejects.toThrow('offline');
      expect(await AsyncStorage.getItem('nurtureai-local-user-memory-user-1')).toBe('old notes');
    });

    it('does not say a report was stored', async () => {
      await expect(chatService.reportAiResponse('user-1', 'ai-1', 'text')).rejects.toThrow('offline');
    });
  });

  it('stores a reported reply, linked to its message when that one is saved', async () => {
    const reports = table({ data: null, error: null });
    from.mockImplementation(() => reports);

    await chatService.reportAiResponse('user-1', '20000000-0000-4000-8000-00000000000d', 'Unsafe advice');
    await chatService.reportAiResponse('user-1', 'ai-1767000000000', 'Unsafe advice');

    expect(from).toHaveBeenCalledWith('ai_response_reports');
    expect((reports.insert as jest.Mock).mock.calls.map(([row]) => row)).toEqual([
      { user_id: 'user-1', message_id: '20000000-0000-4000-8000-00000000000d', content: 'Unsafe advice' },
      { user_id: 'user-1', message_id: null, content: 'Unsafe advice' },
    ]);
  });
});
