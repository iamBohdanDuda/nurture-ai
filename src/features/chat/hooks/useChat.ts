import { useState, useCallback, useRef, useEffect } from 'react';
import { Alert } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/services/api';
import { useChatStore } from '@/stores/chatStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useAuthStore } from '@/stores/authStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { usePregnancyWeek } from '@/hooks/usePregnancyWeek';
import { useSendMessage, useChatMessages, useUserMemory, useUpdateUserMemory, useChats, useDeleteChat } from './useChatMessages';
import { chatService } from '../services/chatService';
import { trackingService } from '@/features/tracking/services/trackingService';
import { formatUserMessageContent } from '../utils/messageContent';
import {
  parseHealthLogProposal,
  type BloodPressureProposalPayload,
  type GlucoseProposalPayload,
} from '../utils/healthLogProposal';
import { classifyBloodPressure, getBloodPressureNotice } from '@/utils/bloodPressure';
import { type ChatMessageUI, type ChatMessageWithProposals } from '@/types/common';
import { type HealthLogProposal } from '@/types/database';

const AI_USER = { _id: 'nurtureai', name: 'NurtureAI' };
const CURRENT_USER_ID = 'current-user';

/**
 * Convert DB ChatMessage to GiftedChat-compatible ChatMessageUI.
 */
function toUIMessage(dbMsg: ChatMessageWithProposals): ChatMessageUI {
  return {
    _id: dbMsg.id,
    text: dbMsg.content,
    createdAt: new Date(dbMsg.created_at),
    user: dbMsg.role === 'assistant' ? AI_USER : { _id: CURRENT_USER_ID },
    image: dbMsg.image_url ?? undefined,
    toolCallHint: dbMsg.tool_call_hint ?? undefined,
    suggestedQuestions: dbMsg.suggested_questions ?? undefined,
    proposedLogs: dbMsg.proposedLogs?.length ? dbMsg.proposedLogs : undefined,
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
  const { currentWeek } = usePregnancyWeek();
  const {
    isStreaming,
    weeklyMessageCount,
    weeklyMessageLimit,
    userMemoryMd,
    setStreaming,
    incrementMessageCount,
    setWeeklyMessageCount,
    canSendMessage,
    setUserMemory,
    activeChatId,
    setActiveChatId,
  } = useChatStore();

  const [localMessages, setLocalMessages] = useState<ChatMessageUI[]>([]);
  const {
    data: dbMessages,
    isLoading: isLoadingHistory,
    isError: isHistoryError,
    refetch: refetchHistory,
  } = useChatMessages(activeChatId);
  const { data: chats, isError: isChatsError, refetch: refetchChats } = useChats();
  const { data: memoryMd, isError: isMemoryError, refetch: refetchMemory } = useUserMemory();
  const sendMessageMutation = useSendMessage();
  const deleteChatMutation = useDeleteChat();
  const updateUserMemoryMutation = useUpdateUserMemory();
  const isMidSendRef = useRef(false);
  // Counts sends and chat switches, so a reply can tell that its chat is no longer on screen.
  const turnRef = useRef(0);
  const syncedChatIdRef = useRef<string | null>(null);

  // Sync messages when activeChatId or dbMessages changes. Switching to another chat clears
  // the previous list while its history loads; a brand-new chat keeps the optimistic messages.
  useEffect(() => {
    if (isMidSendRef.current) return;
    const previousChatId = syncedChatIdRef.current;
    syncedChatIdRef.current = activeChatId;
    if (!activeChatId) {
      setLocalMessages([]);
      return;
    }
    if (dbMessages) {
      setLocalMessages(dbMessages.map(toUIMessage));
    } else if (previousChatId && previousChatId !== activeChatId) {
      setLocalMessages([]);
    }
  }, [activeChatId, dbMessages]);

  // Sync memory markdown
  useEffect(() => {
    if (memoryMd) {
      setUserMemory(memoryMd);
    }
  }, [memoryMd, setUserMemory]);

  // Keep the displayed weekly quota aligned with the server-side ai_usage counter
  useEffect(() => {
    if (isPremium || !userId) return;
    let active = true;
    chatService
      .getWeeklyMessages()
      .then((count) => {
        if (active) setWeeklyMessageCount(count);
      })
      .catch((err) => console.warn('[useChat] Failed to load weekly message usage:', err));
    return () => {
      active = false;
    };
  }, [isPremium, userId, setWeeklyMessageCount]);

  const showSuggestions = localMessages.length === 0 && !isLoadingHistory && !isHistoryError;

  /** Opens another chat. A reply still on its way is saved to the chat it was asked in, not shown here. */
  const switchChat = useCallback(
    (chatId: string | null) => {
      if (chatId && chatId === activeChatId) return;
      turnRef.current += 1;
      isMidSendRef.current = false;
      setStreaming(false);
      setLocalMessages([]);
      setActiveChatId(chatId);
    },
    [activeChatId, setActiveChatId, setStreaming]
  );

  /**
   * Replace the latest user turn (and its reply) with `content` and ask again.
   * Same text = regenerate; new text = edit and resubmit.
   */
  const handleRegenerate = useCallback(
    async (content: string) => {
      if (!activeChatId || isStreaming || isMidSendRef.current) return;
      const turn = (turnRef.current += 1);
      const isOnScreen = () => turnRef.current === turn;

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
          content
        );

        incrementMessageCount();
        queryClient.invalidateQueries({
          queryKey: queryKeys.chatMessages(userId || 'current-user', activeChatId, 0),
        });
        queryClient.invalidateQueries({
          queryKey: queryKeys.chats(userId || 'current-user'),
        });
        if (!isOnScreen()) return;
        const aiMsg = toUIMessage(aiResponse);

        setLocalMessages((prev) => {
          const withoutPending = prev.filter((message) => !message.pending);
          return [aiMsg, ...withoutPending];
        });
      } catch (error: any) {
        console.error('[useChat] handleRegenerate error:', error?.message || error);
        if (error?.message === 'free_limit_reached') {
          setWeeklyMessageCount(weeklyMessageLimit);
        }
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
        if (!isOnScreen()) return;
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
        if (isOnScreen()) {
          setStreaming(false);
          isMidSendRef.current = false;
        }
      }
    },
    [
      activeChatId,
      isStreaming,
      incrementMessageCount,
      setWeeklyMessageCount,
      weeklyMessageLimit,
      userId,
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
      const turn = (turnRef.current += 1);
      const isOnScreen = () => turnRef.current === turn;

      const rawText = message.text ?? '';
      const hasImage = !!message.imageBase64;
      const displayText = formatUserMessageContent(rawText, hasImage);
      console.log('[useChat] handleSend called:', displayText.substring(0, 50));

      // Check freemium limit
      if (!isPremium && !canSendMessage()) {
        console.log('[useChat] Message blocked by freemium limit');
        return { blocked: true };
      }

      // Optimistic: add user message to local state immediately
      const userMsg: ChatMessageUI = {
        _id: `user-${Date.now()}`,
        text: displayText,
        createdAt: new Date(),
        user: { _id: CURRENT_USER_ID },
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
          const titleText = rawText.trim();
          const title = titleText ? `${titleText.substring(0, 30)}...` : 'Photo chat';
          const newChat = await chatService.createChat(effectiveUserId, title);
          currentChatId = newChat.id;
          if (isOnScreen()) setActiveChatId(currentChatId);
        }

        const aiResponse = await sendMessageMutation.mutateAsync({
          chatId: currentChatId,
          content: rawText,
          imageBase64: message.imageBase64,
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

        if (!isOnScreen()) return { blocked: false };
        // Add AI response to local state
        const aiMsg = toUIMessage(aiResponse);
        setLocalMessages((prev) => [
          aiMsg,
          ...prev.filter((item) => !item.pending),
        ]);
      } catch (error: any) {
        console.error('[useChat] handleSend error:', error?.message || error);
        if (error?.message === 'free_limit_reached') {
          setWeeklyMessageCount(weeklyMessageLimit);
        }
        if (!isOnScreen()) return { blocked: false };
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
        if (isOnScreen()) {
          setStreaming(false);
          // The post-send refetch lands after this and replaces the optimistic messages with DB rows.
          isMidSendRef.current = false;
        }
      }

      return { blocked: false };
    },
    [userId, isPremium, canSendMessage, incrementMessageCount, setWeeklyMessageCount, weeklyMessageLimit, setStreaming, sendMessageMutation, activeChatId, setActiveChatId, isStreaming]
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

  const updateProposalStatus = useCallback(
    (proposalId: string, status: 'confirmed' | 'dismissed') => {
      setLocalMessages((prev) =>
        prev.map((message) =>
          message.proposedLogs?.some((proposal) => proposal.id === proposalId)
            ? {
                ...message,
                proposedLogs: message.proposedLogs.map((proposal) =>
                  proposal.id === proposalId
                    ? { ...proposal, status, resolved_at: new Date().toISOString() }
                    : proposal
                ),
              }
            : message
        )
      );
    },
    []
  );

  const handleConfirmProposals = useCallback(
    async (proposals: HealthLogProposal[]) => {
      if (!userId) throw new Error('Please sign in to save these readings.');
      const pending = proposals.filter((proposal) => proposal.status === 'pending');
      if (!pending.length) return;
      const notices: { title: string; body: string }[] = [];

      for (const proposal of pending) {
        const payload = parseHealthLogProposal(proposal);
        if (!payload) throw new Error('This reading is incomplete or out of range.');
        // Same id and time on every attempt: if marking the card confirmed fails, trying again
        // must not save the reading a second time.
        const saved = { id: proposal.id, loggedAt: payload.logged_at ?? proposal.created_at };

        if (proposal.kind === 'glucose') {
          const glucose = payload as GlucoseProposalPayload;
          const log = await trackingService.logGlucose(userId, glucose.value_mgdl, glucose.context, currentWeek, saved);
          useTrackingStore.getState().addGlucoseLog(log);
        } else {
          const bp = payload as BloodPressureProposalPayload;
          const log = await trackingService.logBloodPressure(
            userId,
            bp.systolic_mmhg,
            bp.diastolic_mmhg,
            currentWeek,
            { ...saved, pulseBpm: bp.pulse_bpm ?? null }
          );
          useTrackingStore.getState().addBloodPressureLog(log);
          const notice = getBloodPressureNotice(
            classifyBloodPressure(bp.systolic_mmhg, bp.diastolic_mmhg)
          );
          if (notice) notices.push(notice);
        }

        await chatService.resolveHealthLogProposal(userId, proposal.id, 'confirmed');
        updateProposalStatus(proposal.id, 'confirmed');
      }

      const uniqueNotices = Array.from(
        new Map(notices.map((notice) => [`${notice.title}\n${notice.body}`, notice])).values()
      );
      if (uniqueNotices.length) {
        Alert.alert(
          uniqueNotices[0].title,
          uniqueNotices.map((notice) => notice.body).join('\n\n')
        );
      }
      if (activeChatId) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.chatMessages(userId, activeChatId, 0),
        });
      }
    },
    [userId, currentWeek, activeChatId, queryClient, updateProposalStatus]
  );

  const handleDismissProposals = useCallback(
    async (proposals: HealthLogProposal[]) => {
      const pending = proposals.filter((proposal) => proposal.status === 'pending');
      if (!pending.length) return;
      for (const proposal of pending) {
        if (userId) {
          await chatService.resolveHealthLogProposal(userId, proposal.id, 'dismissed');
        }
        updateProposalStatus(proposal.id, 'dismissed');
      }
      if (userId && activeChatId) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.chatMessages(userId, activeChatId, 0),
        });
      }
    },
    [userId, activeChatId, queryClient, updateProposalStatus]
  );

  const reportResponse = useCallback(
    async (messageId: string, content: string) => {
      if (!userId) throw new Error('Please sign in to report a reply.');
      await chatService.reportAiResponse(userId, messageId, content);
    },
    [userId]
  );

  return {
    messages: localMessages,
    isStreaming,
    isLoadingHistory,
    weeklyMessageCount,
    weeklyMessageLimit,
    isPremium,
    showSuggestions,
    handleSend,
    handleRegenerate,
    handleSuggestedQuestion,
    handleConfirmProposals,
    handleDismissProposals,
    canSendMessage: isPremium || canSendMessage(),
    chats: chats ?? [],
    isChatsError,
    refetchChats,
    isHistoryError,
    refetchHistory,
    activeChatId,
    setActiveChatId: switchChat,
    reportResponse,
    deleteChat: deleteChatMutation.mutateAsync,
    userMemory: memoryMd || userMemoryMd,
    isMemoryError: isMemoryError && !memoryMd,
    refetchMemory,
    updateUserMemory: updateUserMemoryMutation.mutateAsync,
    isUpdatingMemory: updateUserMemoryMutation.isPending,
  };
}
