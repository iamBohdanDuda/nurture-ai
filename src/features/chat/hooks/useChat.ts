import { useState, useCallback, useRef, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/services/api';
import { useChatStore } from '@/stores/chatStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useAuthStore } from '@/stores/authStore';
import { useSendMessage, useChatMessages, useUserMemory, useUpdateUserMemory, useChats, useDeleteChat } from './useChatMessages';
import { chatService } from '../services/chatService';
import { type ChatMessageUI } from '@/types/common';
import { type ChatMessage } from '@/types/database';

const AI_USER = { _id: 'nurtureai', name: 'NurtureAI' };
const CURRENT_USER_ID = 'current-user';

/**
 * Convert DB ChatMessage to GiftedChat-compatible ChatMessageUI.
 */
function toUIMessage(dbMsg: ChatMessage): ChatMessageUI {
  return {
    _id: dbMsg.id,
    text: dbMsg.content,
    createdAt: new Date(dbMsg.created_at),
    user: dbMsg.role === 'assistant' ? AI_USER : { _id: CURRENT_USER_ID },
    image: dbMsg.image_url ?? undefined,
    toolCallHint: dbMsg.tool_call_hint ?? undefined,
    suggestedQuestions: dbMsg.suggested_questions ?? undefined,
  };
}

/**
 * Main chat orchestration hook.
 * Combines store state, message fetching, sending, and limit enforcement.
 */
export function useChat() {
  const userId = useAuthStore((s) => s.user?.id);
  const queryClient = useQueryClient();
  const isPremium = useSubscriptionStore((s) => s.isPremium);
  const {
    isStreaming,
    weeklyMessageCount,
    weeklyMessageLimit,
    userMemoryMd,
    selectedProvider,
    selectedModel,
    setStreaming,
    incrementMessageCount,
    canSendMessage,
    setUserMemory,
    setSelectedProvider,
    activeChatId,
    setActiveChatId,
  } = useChatStore();

  const [localMessages, setLocalMessages] = useState<ChatMessageUI[]>([]);
  const { data: dbMessages, isLoading: isLoadingHistory } = useChatMessages(activeChatId);
  const { data: chats } = useChats();
  const { data: memoryMd } = useUserMemory();
  const sendMessageMutation = useSendMessage();
  const deleteChatMutation = useDeleteChat();
  const updateUserMemoryMutation = useUpdateUserMemory();
  const isMidSendRef = useRef(false);

  // Sync messages when activeChatId or dbMessages changes. While a chat is still loading the
  // list is empty, so the loader shows instead of the previous chat's messages.
  useEffect(() => {
    if (isMidSendRef.current) return;
    setLocalMessages(activeChatId && dbMessages ? dbMessages.map(toUIMessage) : []);
  }, [activeChatId, dbMessages]);

  // Sync memory markdown
  useEffect(() => {
    if (memoryMd) {
      setUserMemory(memoryMd);
    }
  }, [memoryMd, setUserMemory]);

  const showSuggestions = localMessages.length === 0 && !isLoadingHistory;

  /**
   * Replace the latest user turn (and its reply) with `content` and ask again.
   * Same text = regenerate; new text = edit and resubmit.
   */
  const handleRegenerate = useCallback(
    async (content: string) => {
      if (!activeChatId || isStreaming || isMidSendRef.current) return;

      const thinkingMsg: ChatMessageUI = {
        _id: `thinking-${Date.now()}`,
        text: '',
        createdAt: new Date(),
        user: AI_USER,
        pending: true,
      };

      setLocalMessages((prev) => {
        const latestUser = prev.findIndex((message) => message.user._id === CURRENT_USER_ID);
        if (latestUser < 0) return [thinkingMsg, ...prev];
        return [thinkingMsg, { ...prev[latestUser], text: content }, ...prev.slice(latestUser + 1)];
      });
      setStreaming(true);
      isMidSendRef.current = true;

      try {
        const aiResponse = await chatService.regenerateMessage(
          userId || 'current-user',
          activeChatId,
          content,
          selectedProvider,
          selectedModel
        );

        incrementMessageCount();
        queryClient.invalidateQueries({
          queryKey: queryKeys.chatMessages(userId || 'current-user', activeChatId, 0),
        });
        queryClient.invalidateQueries({
          queryKey: queryKeys.chats(userId || 'current-user'),
        });
        const aiMsg = toUIMessage(aiResponse);

        setLocalMessages((prev) => {
          const withoutPending = prev.filter((message) => !message.pending);
          return [aiMsg, ...withoutPending];
        });
      } catch (error: any) {
        console.error('[useChat] handleRegenerate error:', error?.message || error);
        // Refetch while isMidSendRef is still set: the cache gets the real DB state,
        // and the sync doesn't wipe the error bubble added below.
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: queryKeys.chatMessages(userId || 'current-user', activeChatId, 0),
          }),
          queryClient.invalidateQueries({
            queryKey: queryKeys.chats(userId || 'current-user'),
          }),
        ]);
        const errorMsg: ChatMessageUI = {
          _id: `error-${Date.now()}`,
          text: "I'm sorry, I couldn't process your message. Please try again.",
          createdAt: new Date(),
          user: AI_USER,
        };
        setLocalMessages((prev) => [
          errorMsg,
          ...prev.filter((item) => !item.pending),
        ]);
      } finally {
        setStreaming(false);
        isMidSendRef.current = false;
      }
    },
    [
      activeChatId,
      isStreaming,
      incrementMessageCount,
      userId,
      selectedModel,
      selectedProvider,
      setStreaming,
      queryClient,
    ]
  );

  /**
   * Send a message. Handles optimistic UI, limit checks, and AI response.
   */
  const handleSend = useCallback(
    async (messages: ChatMessageUI[]) => {
      const message = messages[0];
      if (!message || isMidSendRef.current || isStreaming) return;

      console.log('[useChat] handleSend called:', message.text?.substring(0, 50));

      // Check freemium limit
      if (!isPremium && !canSendMessage()) {
        console.log('[useChat] Message blocked by freemium limit');
        return { blocked: true };
      }

      // Optimistic: add user message to local state immediately
      const userMsg: ChatMessageUI = {
        _id: `user-${Date.now()}`,
        text: message.text,
        createdAt: new Date(),
        user: { _id: CURRENT_USER_ID },
        image: message.image,
      };

      const thinkingMsg: ChatMessageUI = {
        _id: `thinking-${Date.now()}`,
        text: '',
        createdAt: new Date(),
        user: AI_USER,
        pending: true,
      };

      setLocalMessages((prev) => [thinkingMsg, userMsg, ...prev]);
      setStreaming(true);
      isMidSendRef.current = true;
      console.log('[useChat] Streaming set to true, calling sendMessage...');

      try {
        let currentChatId = activeChatId;
        if (!currentChatId) {
          const effectiveUserId = userId || 'current-user';
          const newChat = await chatService.createChat(effectiveUserId, message.text.substring(0, 30) + '...');
          currentChatId = newChat.id;
          setActiveChatId(currentChatId);
        }

        const aiResponse = await sendMessageMutation.mutateAsync({
          chatId: currentChatId,
          content: message.text,
          imageUrl: message.image,
          provider: selectedProvider,
          model: selectedModel,
        });

        console.log('[useChat] AI response received:', aiResponse?.content?.substring(0, 80));
        // Counted only when answered, like the server counter
        incrementMessageCount();

        // If AI updated memory notes, sync immediately to store
        if (
          aiResponse.tool_call_hint?.toLowerCase().includes('memory') ||
          aiResponse.tool_call_hint?.toLowerCase().includes('notes')
        ) {
          const freshMemory = await chatService.getUserMemory(userId || 'current-user');
          setUserMemory(freshMemory);
        }

        // Add AI response to local state
        const aiMsg = toUIMessage(aiResponse);
        setLocalMessages((prev) => [
          aiMsg,
          ...prev.filter((item) => !item.pending),
        ]);
      } catch (error: any) {
        console.error('[useChat] handleSend error:', error?.message || error);
        // Add error message
        const errorMsg: ChatMessageUI = {
          _id: `error-${Date.now()}`,
          text: error?.message === 'free_limit_reached'
            ? "You've used this week's free messages. Upgrade to Nurture Pro for unlimited chats."
            : "I'm sorry, I couldn't process your message. Please try again.",
          createdAt: new Date(),
          user: AI_USER,
        };
        setLocalMessages((prev) => [
          errorMsg,
          ...prev.filter((item) => !item.pending),
        ]);
      } finally {
        setStreaming(false);
        console.log('[useChat] Streaming set to false');
        // The post-send refetch lands after this and replaces the optimistic messages with DB rows.
        isMidSendRef.current = false;
      }

      return { blocked: false };
    },
    [userId, isPremium, canSendMessage, incrementMessageCount, setStreaming, sendMessageMutation, selectedProvider, selectedModel, activeChatId, setActiveChatId, isStreaming]
  );

  /**
   * Send a suggested question as if the user typed it.
   */
  const handleSuggestedQuestion = useCallback(
    (question: string) => {
      const msg: ChatMessageUI = {
        _id: `suggest-${Date.now()}`,
        text: question,
        createdAt: new Date(),
        user: { _id: CURRENT_USER_ID },
      };
      handleSend([msg]);
    },
    [handleSend]
  );

  return {
    messages: localMessages,
    isStreaming,
    isLoadingHistory,
    weeklyMessageCount,
    weeklyMessageLimit,
    isPremium,
    showSuggestions,
    selectedProvider,
    selectedModel,
    setSelectedProvider,
    isSending: sendMessageMutation.isPending,
    handleSend,
    handleRegenerate,
    handleSuggestedQuestion,
    canSendMessage: isPremium || canSendMessage(),
    chats: chats ?? [],
    activeChatId,
    setActiveChatId,
    deleteChat: deleteChatMutation.mutateAsync,
    userMemory: memoryMd || userMemoryMd,
    updateUserMemory: updateUserMemoryMutation.mutateAsync,
    isUpdatingMemory: updateUserMemoryMutation.isPending,
  };
}
