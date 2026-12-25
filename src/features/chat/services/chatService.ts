import { supabase, invokeFunction } from '@/config/supabase';
import { type ChatMessage, type ChatSession, type HealthLogProposal } from '@/types/database';
import { type ChatMessageWithProposals } from '@/types/common';
import { trackingService } from '@/features/tracking/services/trackingService';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { formatUserMessageContent, stripImageMarker } from '../utils/messageContent';
import { parseProposedLogs, type ProposedLogInput } from '../utils/healthLogProposal';

const LOCAL_CHATS_KEY = 'nurtureai-local-chats-list';
const LOCAL_MESSAGES_KEY_PREFIX = 'nurtureai-local-messages-';
const LOCAL_MEMORY_KEY_PREFIX = 'nurtureai-local-user-memory-';
const AI_HISTORY_LIMIT = 20; // matches MAX_HISTORY in the chat-orchestrator edge function

export const chatService = {
  /**
   * Helper: Retrieve locally stored chat sessions.
   */
  async getLocalChats(userId: string): Promise<ChatSession[]> {
    try {
      const raw = await AsyncStorage.getItem(`${LOCAL_CHATS_KEY}_${userId}`);
      if (!raw) return [];
      return JSON.parse(raw);
    } catch (e) {
      console.warn('[ChatService] getLocalChats error:', e);
      return [];
    }
  },

  /**
   * Helper: Save or update a local chat session.
   */
  async saveLocalChat(userId: string, chat: ChatSession): Promise<void> {
    try {
      const existing = await this.getLocalChats(userId);
      const index = existing.findIndex((c) => c.id === chat.id);
      let updated: ChatSession[];
      if (index >= 0) {
        updated = [...existing];
        updated[index] = { ...updated[index], ...chat, updated_at: new Date().toISOString() };
      } else {
        updated = [chat, ...existing];
      }
      await AsyncStorage.setItem(`${LOCAL_CHATS_KEY}_${userId}`, JSON.stringify(updated));
    } catch (e) {
      console.warn('[ChatService] saveLocalChat error:', e);
    }
  },

  /**
   * Helper: Delete local chat session and its stored messages.
   */
  async deleteLocalChat(userId: string, chatId: string): Promise<void> {
    try {
      const existing = await this.getLocalChats(userId);
      const filtered = existing.filter((c) => c.id !== chatId);
      await AsyncStorage.setItem(`${LOCAL_CHATS_KEY}_${userId}`, JSON.stringify(filtered));
      await AsyncStorage.removeItem(`${LOCAL_MESSAGES_KEY_PREFIX}${chatId}`);
    } catch (e) {
      console.warn('[ChatService] deleteLocalChat error:', e);
    }
  },

  /**
   * Helper: Retrieve locally stored messages for a chat session.
   */
  async getLocalMessages(chatId: string): Promise<ChatMessage[]> {
    try {
      const raw = await AsyncStorage.getItem(`${LOCAL_MESSAGES_KEY_PREFIX}${chatId}`);
      if (!raw) return [];
      return JSON.parse(raw);
    } catch (e) {
      console.warn('[ChatService] getLocalMessages error:', e);
      return [];
    }
  },

  /**
   * Helper: Save a message locally under the given chatId.
   */
  async saveLocalMessage(chatId: string, message: ChatMessage): Promise<void> {
    try {
      const existing = await this.getLocalMessages(chatId);
      const foundIdx = existing.findIndex((m) => m.id === message.id);
      let updated: ChatMessage[];
      if (foundIdx >= 0) {
        updated = [...existing];
        updated[foundIdx] = message;
      } else {
        updated = [message, ...existing];
      }
      await AsyncStorage.setItem(`${LOCAL_MESSAGES_KEY_PREFIX}${chatId}`, JSON.stringify(updated));
    } catch (e) {
      console.warn('[ChatService] saveLocalMessage error:', e);
    }
  },

  /**
   * Fetch chat sessions (combining local storage and Supabase remote).
   */
  async getChats(userId: string): Promise<ChatSession[]> {
    console.log(`[DB: chatService] getChats (user: ${userId})`);
    const localChats = await this.getLocalChats(userId);

    let remoteChats: ChatSession[] = [];
    try {
      const { data, error } = await supabase
        .from('chats')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      remoteChats = data ?? [];
    } catch (err: any) {
      // Nothing cached either: an empty list would look like the conversations were lost.
      if (localChats.length === 0) throw err;
      console.warn('[ChatService] getChats remote notice:', err?.message || err);
    }

    // Merge remote and local by id, newest first
    const map = new Map<string, ChatSession>();
    for (const c of localChats) {
      map.set(c.id, c);
    }
    for (const c of remoteChats) {
      map.set(c.id, c);
    }

    return Array.from(map.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  },

  /**
   * Create a new chat session. Throws when the server insert fails: a local-only chat id
   * can never sync (chat_history.chat_id must reference a real chats row).
   */
  async createChat(userId: string, title: string): Promise<ChatSession> {
    console.log(`[DB: chatService] INSERT into chats (user: ${userId}, title: ${title})`);
    const { data: chat, error } = await supabase
      .from('chats')
      .insert({ user_id: userId, title })
      .select()
      .single();
    if (error) throw error;

    await this.saveLocalChat(userId, chat);
    return chat;
  },

  /**
   * Delete a chat session and all its messages.
   */
  async deleteChat(userId: string, chatId: string): Promise<void> {
    console.log(`[DB: chatService] DELETE chat: ${chatId}`);
    const { error } = await supabase
      .from('chats')
      .delete()
      .eq('id', chatId)
      .eq('user_id', userId);

    if (error) {
      throw new Error(`Could not delete the chat: ${error.message}`);
    }

    await this.deleteLocalChat(userId, chatId);
  },

  /**
   * Fetch chat history (combining local storage and Supabase).
   */
  async getMessages(
    userId: string,
    chatId: string | null,
    limit = 50,
    offset = 0
  ): Promise<ChatMessageWithProposals[]> {
    if (!chatId) {
      return [];
    }

    const localMsgs = await this.getLocalMessages(chatId);
    let remoteMsgs: ChatMessage[] = [];

    try {
      const { data, error } = await supabase
        .from('chat_history')
        .select('*')
        .eq('user_id', userId)
        .eq('chat_id', chatId)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) throw error;
      remoteMsgs = data ?? [];
    } catch (err: any) {
      if (localMsgs.length === 0) throw err;
      console.warn('[ChatService] getMessages network error:', err?.message || err);
    }

    // Merge by id
    const map = new Map<string, ChatMessage>();
    for (const m of localMsgs) {
      map.set(m.id, m);
    }
    for (const m of remoteMsgs) {
      map.set(m.id, m);
    }

    const merged = Array.from(map.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    const page = merged.slice(offset, offset + limit);
    const proposalMessageIds = page
      .map((message) => message.id)
      .filter((id) => !id.startsWith('user-') && !id.startsWith('ai-'));
    if (proposalMessageIds.length === 0) return page;

    try {
      const { data, error } = await supabase
        .from('health_log_proposals')
        .select('*')
        .eq('user_id', userId)
        .eq('chat_id', chatId)
        .in('message_id', proposalMessageIds)
        .order('created_at', { ascending: true });

      if (!error && data) {
        const byMessage = new Map<string, HealthLogProposal[]>();
        for (const proposal of data as HealthLogProposal[]) {
          if (!proposal.message_id) continue;
          const list = byMessage.get(proposal.message_id) ?? [];
          list.push(proposal);
          byMessage.set(proposal.message_id, list);
        }
        return page.map((message) => ({
          ...message,
          proposedLogs: byMessage.get(message.id) ?? [],
        }));
      }
    } catch (err: any) {
      console.warn('[ChatService] getMessages proposals error:', err?.message || err);
    }

    return page;
  },

  /**
   * Send a user message and get the AI response from the chat-orchestrator Edge Function.
   * All model calls happen server-side; failures throw so the UI shows an error instead of a fake reply.
   * Chat images are sent transiently as base64 and never stored; chat history keeps an [Image] marker.
   */
  async sendMessage(
    userId: string,
    chatId: string,
    content: string,
    imageBase64?: string
  ): Promise<ChatMessageWithProposals> {
    console.log('[ChatService] sendMessage called:', { chatId, hasImage: !!imageBase64 });
    const hasImage = !!imageBase64;
    const storedContent = formatUserMessageContent(content, hasImage);

    // 1. Persist the user message. Prefer the server row so local and remote copies share one id.
    let userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      user_id: userId,
      chat_id: chatId,
      role: 'user',
      content: storedContent,
      image_url: null,
      tool_call_hint: null,
      created_at: new Date().toISOString(),
    };
    try {
      const { data, error } = await supabase
        .from('chat_history')
        .insert({ user_id: userId, chat_id: chatId, role: 'user' as const, content: storedContent, image_url: null })
        .select()
        .single();
      if (!error && data) userMessage = data;
      else if (error) console.warn('[ChatService] Supabase user message insert notice:', error.message);
    } catch (err: any) {
      console.warn('[ChatService] Supabase user message insert network notice:', err?.message || err);
    }
    await this.saveLocalMessage(chatId, userMessage);

    // Ensure chat session is saved / updated locally
    const existingChats = await this.getLocalChats(userId);
    const existing = existingChats.find((c) => c.id === chatId);
    const titleSource = stripImageMarker(storedContent).trim() || 'Photo chat';
    const chatTitle = existing?.title && existing.title !== 'New Chat'
      ? existing.title
      : titleSource.substring(0, 36).trim() + (titleSource.length > 36 ? '...' : '');

    await this.saveLocalChat(userId, {
      id: chatId,
      user_id: userId,
      title: chatTitle,
      created_at: existing?.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    // 2. History already contains the message saved above, so it isn't appended again.
    // The current turn's stored content carries the [Image] marker; send the clean text + image separately.
    const history = (await this.getMessages(userId, chatId, AI_HISTORY_LIMIT))
      .reverse()
      .map((m) => ({ role: m.role, content: m.content }));
    if (hasImage && history.length > 0) {
      const last = history[history.length - 1];
      if (last.role === 'user') last.content = content.trim();
    }
    const healthContext = await trackingService.getAggregatedAIContext(userId);

    const result = await invokeFunction<{
      reply: string;
      tool_call_hint: string | null;
      suggested_questions?: string[];
      proposed_logs?: unknown;
    }>('chat-orchestrator', {
      messages: history,
      health_context: healthContext,
      utc_offset_minutes: -new Date().getTimezoneOffset(),
      ...(imageBase64 ? { image_base64: imageBase64 } : {}),
    });
    const proposedLogs = parseProposedLogs(result.proposed_logs);
    return this.saveAndReturnAIResponse(
      userId,
      chatId,
      result.reply,
      result.tool_call_hint ?? undefined,
      result.suggested_questions,
      proposedLogs
    );
  },

  /**
   * Replace the latest user turn: delete it and the reply after it, then send `content`
   * (the same text to regenerate, new text to edit and resubmit).
   */
  async regenerateMessage(
    userId: string,
    chatId: string,
    content: string
  ): Promise<ChatMessage> {
    const messages = await this.getMessages(userId, chatId, AI_HISTORY_LIMIT);
    const targetIndex = messages.findIndex((message) => message.role === 'user');
    if (targetIndex < 0) {
      throw new Error('Could not find a message to regenerate.');
    }

    // getMessages is newest-first: index 0 through the latest user turn is replaced.
    const discardedMessages = messages.slice(0, targetIndex + 1);
    const discardedIds = discardedMessages
      .map((message) => message.id)
      .filter((id) => !id.startsWith('user-') && !id.startsWith('ai-'));

    if (discardedIds.length > 0) {
      const { error } = await supabase
        .from('chat_history')
        .delete()
        .in('id', discardedIds)
        .eq('chat_id', chatId)
        .eq('user_id', userId);

      if (error) {
        throw new Error(`Could not reset the chat branch: ${error.message}`);
      }
    }

    const localMessages = await this.getLocalMessages(chatId);
    const discardedLocalIds = new Set(discardedMessages.map((message) => message.id));
    await AsyncStorage.setItem(
      `${LOCAL_MESSAGES_KEY_PREFIX}${chatId}`,
      JSON.stringify(
        localMessages.filter((message) => !discardedLocalIds.has(message.id))
      )
    );

    return this.sendMessage(userId, chatId, content);
  },

  /**
   * Save AI response to DB and return ChatMessage object with toolCallHint and follow-up questions.
   */
  async saveAndReturnAIResponse(
    userId: string,
    chatId: string,
    content: string,
    toolCallHint?: string,
    suggestedQuestions?: string[],
    proposedLogs?: ProposedLogInput[]
  ): Promise<ChatMessageWithProposals> {
    console.log(`[DB: chatService] saveAndReturnAIResponse (chatId: ${chatId}, toolHint: ${toolCallHint || 'none'})`);

    const questions = suggestedQuestions?.length ? suggestedQuestions : null;
    let finalMsg: ChatMessage = {
      id: `ai-${Date.now()}`,
      user_id: userId,
      chat_id: chatId,
      role: 'assistant',
      content,
      image_url: null,
      tool_call_hint: toolCallHint ?? null,
      suggested_questions: questions,
      created_at: new Date().toISOString(),
    };

    try {
      const { data, error } = await supabase
        .from('chat_history')
        .insert({
          user_id: userId,
          chat_id: chatId,
          role: 'assistant' as const,
          content,
          image_url: null,
          tool_call_hint: toolCallHint ?? null,
          suggested_questions: questions,
        })
        .select()
        .single();

      if (!error && data) {
        finalMsg = data;
      } else if (error) {
        console.warn('[ChatService] save AI response failed:', error.message);
      }
    } catch (err: any) {
      console.warn('[ChatService] save AI response remote insert error:', err?.message || err);
    }

    // Save locally
    await this.saveLocalMessage(chatId, finalMsg);

    let savedProposals: HealthLogProposal[] = [];
    if (proposedLogs?.length && !finalMsg.id.startsWith('ai-')) {
      try {
        const { data, error } = await supabase
          .from('health_log_proposals')
          .insert(
            proposedLogs.map((proposal) => ({
              user_id: userId,
              chat_id: chatId,
              message_id: finalMsg.id,
              kind: proposal.kind,
              payload: proposal.payload,
            }))
          )
          .select();
        if (error) {
          console.warn('[ChatService] save health log proposals failed:', error.message);
        } else if (data) {
          savedProposals = data as HealthLogProposal[];
        }
      } catch (err: any) {
        console.warn('[ChatService] save health log proposals error:', err?.message || err);
      }
    }

    return { ...finalMsg, proposedLogs: savedProposals };
  },

  /** Confirm or dismiss an AI-proposed health log card (only the owner can update it via RLS). */
  async resolveHealthLogProposal(
    userId: string,
    proposalId: string,
    status: 'confirmed' | 'dismissed'
  ): Promise<void> {
    const { error } = await supabase
      .from('health_log_proposals')
      .update({ status, resolved_at: new Date().toISOString() })
      .eq('id', proposalId)
      .eq('user_id', userId);
    if (error) throw error;
  },

  /**
   * This week's chat messages already consumed on the free plan (server-side counter).
   */
  async getWeeklyMessages(): Promise<number> {
    const { data, error } = await supabase.rpc('get_ai_usage').maybeSingle();
    if (error) throw error;
    return (data as { messages?: number } | null)?.messages ?? 0;
  },

  /**
   * Get the user's condensed memory markdown notes.
   * Checks local storage and Supabase remote, keeping them in sync.
   */
  async getUserMemory(userId: string): Promise<string> {
    let localMemory: string | null = null;
    try {
      localMemory = await AsyncStorage.getItem(`${LOCAL_MEMORY_KEY_PREFIX}${userId}`);
    } catch (e) {
      // ignore
    }

    try {
      const { data, error } = await supabase
        .from('user_memory')
        .select('markdown_summary')
        .eq('user_id', userId)
        .maybeSingle();

      if (error) throw error;
      if (data?.markdown_summary) {
        // Sync to local cache
        await AsyncStorage.setItem(`${LOCAL_MEMORY_KEY_PREFIX}${userId}`, data.markdown_summary);
        return data.markdown_summary;
      }
    } catch (err: any) {
      // Shown as "no notes yet", a failed load would invite the user to save over the real notes.
      if (!localMemory) throw err;
      console.warn('[ChatService] getUserMemory network error:', err?.message || err);
    }

    return localMemory || 'No notes recorded yet.';
  },

  /**
   * Save or update the user's persistent memory notes (manual edits from the Memory screen).
   * Throws when the server refuses: the AI reads the server copy, so a local-only edit has no effect.
   */
  async updateUserMemory(userId: string, markdownSummary: string): Promise<string> {
    console.log(`[DB: chatService] updateUserMemory (user: ${userId})`);
    const cleanSummary = (markdownSummary || '').trim();

    const { error } = await supabase
      .from('user_memory')
      .upsert(
        {
          user_id: userId,
          markdown_summary: cleanSummary,
          last_updated: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
    if (error) throw error;

    await AsyncStorage.setItem(`${LOCAL_MEMORY_KEY_PREFIX}${userId}`, cleanSummary).catch((e) =>
      console.warn('[ChatService] Error saving local memory:', e)
    );
    return cleanSummary;
  },

  /** Stores AI output the user reported, for safety review. Meal scans have no chat message, so no id. */
  async reportAiResponse(userId: string, messageId: string | null, content: string): Promise<void> {
    // A reply that never reached the history has a device-made id such as "ai-1767000000000".
    const isSavedMessage = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(messageId ?? '');
    const { error } = await supabase.from('ai_response_reports').insert({
      user_id: userId,
      message_id: isSavedMessage ? messageId : null,
      content: content.slice(0, 20000),
    });
    if (error) throw error;
  },
};
