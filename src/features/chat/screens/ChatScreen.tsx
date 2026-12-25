import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { View, StyleSheet, ActivityIndicator, Alert, Modal, TouchableOpacity, ScrollView, KeyboardAvoidingView, Platform, type TextInput } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { GiftedChat, Message, type IMessage } from 'react-native-gifted-chat';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@shopify/restyle';
import { router } from 'expo-router';
import { Box, Text } from '@/theme/restyleComponents';
import { Button } from '@/components/ui/Button';
import { CloseButton } from '@/components/layout/CloseButton';
import { Touchable } from '@/components/primitives/Touchable';
import { ChatBubble } from '../components/ChatBubble';
import { ChatInputBar } from '../components/ChatInputBar';
import { SuggestedQuestions } from '../components/SuggestedQuestions';
import { MessageActionMenu, type BubbleRect, type MessageMenuAction, type MessageMenuTarget } from '../components/MessageActionMenu';
import { MessageLimitBanner } from '../components/MessageLimitBanner';
import { UserMemoryModal } from '../components/UserMemoryModal';
import { useChat } from '../hooks/useChat';
import { stripImageMarker } from '../utils/messageContent';
import { type Theme } from '@/theme/theme';
import { type ChatMessageUI } from '@/types/common';
import { ArrowsClockwiseIcon, BrainIcon, ChatCircleDotsIcon, ChatsCircleIcon, ClockIcon, CopyIcon, HeartIcon, PencilSimpleIcon, PlusIcon, SparkleIcon, TrashIcon } from 'phosphor-react-native';

type AnimatedListRef = NonNullable<
  React.ComponentProps<typeof GiftedChat>['messagesContainerRef']
> extends React.RefObject<infer T>
  ? T
  : never;

const CURRENT_USER_ID = 'current-user';
// Keep in sync with MAX_IMAGE_BASE64 in supabase/functions/chat-orchestrator/index.ts.
const MAX_CHAT_IMAGE_BASE64 = 8_000_000;

/**
 * Convert our ChatMessageUI to GiftedChat IMessage format.
 */
function toGiftedMessage(msg: ChatMessageUI): IMessage {
  return {
    _id: msg._id,
    text: msg.text,
    createdAt: msg.createdAt,
    user: {
      _id: msg.user._id,
      name: msg.user.name,
      avatar: msg.user.avatar,
    },
    image: msg.image,
    pending: msg.pending,
    toolCallHint: msg.toolCallHint,
    suggestedQuestions: msg.suggestedQuestions,
    proposedLogs: msg.proposedLogs,
  } as any;
}

export function ChatScreen() {
  const theme = useTheme<Theme>();
  const insets = useSafeAreaInsets();
  const {
    messages,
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
    canSendMessage,
    chats,
    isChatsError,
    refetchChats,
    isHistoryError,
    refetchHistory,
    activeChatId,
    setActiveChatId,
    reportResponse,
    deleteChat,
    userMemory,
    isMemoryError,
    refetchMemory,
    updateUserMemory,
    isUpdatingMemory,
  } = useChat();

  const [inputText, setInputText] = useState('');
  const [pendingImage, setPendingImage] = useState<{ uri: string; base64: string } | null>(null);
  const [isChatListVisible, setChatListVisible] = useState(false);
  const [isMemoryModalVisible, setMemoryModalVisible] = useState(false);
  const [messageAction, setMessageAction] = useState<MessageMenuTarget | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const messagesListRef = useRef<AnimatedListRef>(null!);
  // Set on send; once the reply lands, the user's message is scrolled to the top of the screen.
  const scrollToReplyRef = useRef(false);

  // Newest first: the list is inverted.
  const giftedMessages = useMemo(() => messages.map(toGiftedMessage), [messages]);
  const latestUserMessageId = giftedMessages.find((m) => m.user._id === CURRENT_USER_ID)?._id;

  const startReplyAnchor = useCallback(() => {
    scrollToReplyRef.current = true;
    messagesListRef.current?.scrollToOffset({ offset: 0, animated: true });
  }, []);

  const cancelEdit = useCallback(() => {
    setIsEditing(false);
    setInputText('');
    setPendingImage(null);
  }, []);

  // An edit belongs to the chat it started in.
  useEffect(() => {
    setIsEditing(false);
    setPendingImage(null);
  }, [activeChatId]);

  const onPickImage = useCallback(async () => {
    if (isStreaming || !canSendMessage) return;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.5,
        base64: true,
      });
      const asset = result.canceled ? null : result.assets[0];
      if (!asset?.base64) return;
      if (asset.base64.length > MAX_CHAT_IMAGE_BASE64) {
        Alert.alert('Image too large', 'Please choose a smaller image.');
        return;
      }
      setPendingImage({ uri: asset.uri, base64: asset.base64 });
    } catch (err: any) {
      console.warn('Failed to pick chat image:', err?.message || err);
      Alert.alert('Could not attach image', 'Please try choosing the image again.');
    }
  }, [isStreaming, canSendMessage]);

  const onSend = useCallback(() => {
    const trimmed = inputText.trim();
    if (isEditing) {
      if (!trimmed) return;
      setIsEditing(false);
      setInputText('');
      setPendingImage(null);
      startReplyAnchor();
      handleRegenerate(trimmed);
      return;
    }
    if (!trimmed && !pendingImage) return;

    const msg: ChatMessageUI = {
      _id: `input-${Date.now()}`,
      text: trimmed,
      createdAt: new Date(),
      user: { _id: CURRENT_USER_ID },
      imageBase64: pendingImage?.base64,
    };

    handleSend([msg]);
    startReplyAnchor();
    setInputText('');
    setPendingImage(null);
  }, [inputText, isEditing, pendingImage, handleSend, handleRegenerate, startReplyAnchor]);

  const onSuggestedQuestion = useCallback((question: string) => {
    startReplyAnchor();
    handleSuggestedQuestion(question);
  }, [handleSuggestedQuestion, startReplyAnchor]);

  const onLongPressMessage = useCallback((message: IMessage, rect: BubbleRect) => {
    setMessageAction({ message, rect });
  }, []);

  const messageActions: MessageMenuAction[] = [];
  if (messageAction) {
    const { message } = messageAction;
    messageActions.push({
      label: 'Copy',
      icon: CopyIcon,
      onPress: () => {
        setMessageAction(null);
        void Clipboard.setStringAsync(message.text);
      },
    });
    // Latest message only: editing or regenerating replaces that turn and its reply.
    if (message._id === latestUserMessageId && canSendMessage && !isStreaming) {
      messageActions.push(
        {
          label: 'Edit',
          icon: PencilSimpleIcon,
          onPress: () => {
            setMessageAction(null);
            setIsEditing(true);
            setPendingImage(null);
            setInputText(stripImageMarker(message.text));
            // ponytail: wait for the menu's fade-out; focusing under a closing Modal is ignored on iOS
            setTimeout(() => inputRef.current?.focus(), 250);
          },
        },
        {
          label: 'Regenerate response',
          icon: ArrowsClockwiseIcon,
          onPress: () => {
            setMessageAction(null);
            startReplyAnchor();
            handleRegenerate(stripImageMarker(message.text));
          },
        }
      );
    }
  }

  const renderFooter = useCallback(() => {
    return null;
  }, []);

  // Message limit as percentage for inline progress
  const limitPercent = isPremium ? 100 : Math.min(100, (weeklyMessageCount / weeklyMessageLimit) * 100);

  const renderEmpty = useCallback(() => {
    if (isLoadingHistory) {
      return (
        <View style={styles.emptyContainer}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text variant="bodySmall" marginTop="m" color="textMuted">
            Loading chat history...
          </Text>
        </View>
      );
    }
    if (isHistoryError) {
      return (
        <View style={styles.emptyContainer}>
          <Text variant="body" textAlign="center" color="textPrimary" marginBottom="m">
            This conversation could not be loaded. Check your connection and try again.
          </Text>
          <Button title="Try Again" onPress={() => refetchHistory()} variant="outline" size="sm" />
        </View>
      );
    }

    return (
      <View style={styles.emptyContainer}>
        {/* Soft glowing ambient circle */}
        <Box
          width={90}
          height={90}
          borderRadius="full"
          backgroundColor="primaryLight"
          alignItems="center"
          justifyContent="center"
          marginBottom="m"
          borderWidth={1}
          borderColor="border"
          style={{
            shadowColor: theme.colors.shadow,
            shadowOpacity: 0.06,
            shadowOffset: { width: 0, height: 4 },
            shadowRadius: 12,
          }}
        >
          <HeartIcon size={40} color={theme.colors.primary} weight="fill" />
        </Box>
        <Text variant="h2" textAlign="center" color="textPrimary">
          How can I support you today?
        </Text>
        <Text
          variant="bodySmall"
          textAlign="center"
          marginTop="s"
          color="textSecondary"
          paddingHorizontal="l"
        >
          I'm your AI pregnancy wellness companion. Ask me about general nutrition, daily tracking, or upload a meal photo — always consult your healthcare provider for medical advice.
        </Text>
      </View>
    );
  }, [isLoadingHistory, isHistoryError, refetchHistory, theme.colors.primary, theme.colors.shadow, theme.colors.border]);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      // The input bar already pads by insets.bottom (tab bar + home indicator), which the keyboard
      // covers; without this the bar floats that far above the keyboard.
      keyboardVerticalOffset={Platform.OS === 'ios' ? -insets.bottom : 0}
    >
      <Box flex={1} backgroundColor="mainBackground">
        {/* Serene Maternal Header */}
        <Box
          backgroundColor="surfaceElevated"
          style={{
            paddingTop: Math.max(insets.top + 8, 20),
            paddingBottom: 12,
            paddingHorizontal: 16,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: theme.colors.border,
            shadowColor: theme.colors.shadow,
            shadowOpacity: 0.03,
            shadowOffset: { width: 0, height: 2 },
            shadowRadius: 8,
            elevation: 1,
          }}
        >
          <Box flexDirection="row" alignItems="center" justifyContent="space-between" gap="s" marginBottom="s">
            <Box flexDirection="row" alignItems="center" flex={1} style={{ minWidth: 0 }}>
              {/* AI Avatar */}
              <Box
                width={42}
                height={42}
                borderRadius="full"
                backgroundColor="primaryLight"
                alignItems="center"
                justifyContent="center"
                marginRight="s"
                borderWidth={1}
                borderColor="border"
                flexShrink={0}
              >
                <SparkleIcon size={20} color={theme.colors.primary} weight="fill" />
              </Box>
              <Box flex={1} style={{ minWidth: 0 }}>
                <Text variant="h3" color="textPrimary" weight="bold" numberOfLines={1}>
                  Nurture Companion
                </Text>
                <Box flexDirection="row" alignItems="center" marginTop="xs" style={{ minWidth: 0 }}>
                  <Box
                    width={7}
                    height={7}
                    borderRadius="full"
                    backgroundColor={isStreaming ? 'warning' : 'success'}
                    marginRight="xs"
                    flexShrink={0}
                  />
                  <Text
                    variant="caption"
                    color="textMuted"
                    numberOfLines={2}
                    style={{ flexShrink: 1 }}
                  >
                    {isStreaming ? 'Thinking...' : 'AI Wellness Companion • Not Medical Advice'}
                  </Text>
                </Box>
              </Box>
            </Box>

            {/* Header Right Buttons: New Chat, Memory & Previous Chats */}
            <Box flexDirection="row" alignItems="center" gap="xs" flexShrink={0}>
              {/* New Chat Icon-Only Button */}
              <TouchableOpacity
                onPress={() => {
                  setActiveChatId(null);
                  setInputText('');
                  setPendingImage(null);
                  setIsEditing(false);
                }}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Start New Chat"
              >
                <Box
                  width={36}
                  height={36}
                  borderRadius="full"
                  backgroundColor="warmSurfaceSoft"
                  borderWidth={1}
                  borderColor="border"
                  alignItems="center"
                  justifyContent="center"
                >
                  <PlusIcon size={18} color={theme.colors.primary} weight="bold" />
                </Box>
              </TouchableOpacity>

              {/* AI Memory Notes Button */}
              <TouchableOpacity
                onPress={() => setMemoryModalVisible(true)}
                activeOpacity={0.8}
                accessibilityLabel="View AI Memory Notes"
              >
                <Box
                  width={36}
                  height={36}
                  borderRadius="full"
                  backgroundColor="warmSurfaceSoft"
                  borderWidth={1}
                  borderColor="border"
                  alignItems="center"
                  justifyContent="center"
                >
                  <BrainIcon size={18} color={theme.colors.primary} weight="bold" />
                </Box>
              </TouchableOpacity>

              {/* Previous Chats Menu Button */}
              <TouchableOpacity
                onPress={() => setChatListVisible(true)}
                activeOpacity={0.8}
                accessibilityLabel="Open Previous Chats Menu"
              >
                <Box
                  width={36}
                  height={36}
                  borderRadius="full"
                  backgroundColor="warmSurfaceSoft"
                  borderWidth={1}
                  borderColor="border"
                  alignItems="center"
                  justifyContent="center"
                >
                  <ClockIcon size={18} color={theme.colors.textSecondary} weight="bold" />
                </Box>
              </TouchableOpacity>
            </Box>
          </Box>

          {/* Persistent Medical & Emergency Notice */}
          <TouchableOpacity
            onPress={() => router.push('/(modals)/legal?doc=disclaimer')}
            activeOpacity={0.8}
          >
            <Box
              marginTop="xs"
              paddingHorizontal="s"
              paddingVertical="xs"
              borderRadius="m"
              backgroundColor="warmSurfaceSoft"
              borderWidth={1}
              borderColor="border"
            >
              <Text variant="micro" weight="regular" color="textMuted">
                Informational AI only—not medical advice. For emergencies or urgent symptoms, contact your OB-GYN or emergency services.{' '}
                <Text variant="micro" weight="medium" color="primary" style={{ textDecorationLine: 'underline' }}>
                  Disclaimer
                </Text>
              </Text>
            </Box>
          </TouchableOpacity>

          {/* Inline message limit progress card */}
          {!isPremium && (
            <Touchable
              onPress={() => router.push('/(modals)/paywall')}
              activeScale={0.98}
              accessibilityRole="button"
              accessibilityLabel="View upgrade options"
            >
              <Box
                marginTop="s"
                paddingHorizontal="m"
                paddingVertical="s"
                borderRadius="m"
                backgroundColor="warmSurfaceSoft"
                borderWidth={1}
                borderColor="border"
              >
                <Box
                  flexDirection="row"
                  justifyContent="space-between"
                  alignItems="center"
                  marginBottom="xs"
                >
                  <Box flexDirection="row" alignItems="center">
                    <ChatsCircleIcon size={13} color={theme.colors.textSecondary} style={{ marginRight: 6 }} />
                    <Text variant="caption" color="textSecondary" weight="semibold">
                      {weeklyMessageCount}/{weeklyMessageLimit} messages this week
                    </Text>
                  </Box>
                  {weeklyMessageCount >= weeklyMessageLimit ? (
                    <Box
                      backgroundColor="primary"
                      paddingHorizontal="s"
                      borderRadius="full"
                    >
                      <Text variant="caption" color="textInverse" weight="bold">
                        Upgrade
                      </Text>
                    </Box>
                  ) : (
                    <Text variant="caption" color="textMuted">
                      {weeklyMessageLimit - weeklyMessageCount} left
                    </Text>
                  )}
                </Box>

                <Box width="100%" height={4} backgroundColor="border" borderRadius="full" overflow="hidden">
                  <Box
                    height={4}
                    borderRadius="full"
                    backgroundColor={weeklyMessageCount >= weeklyMessageLimit ? 'error' : 'primary'}
                    style={{ width: `${limitPercent}%` }}
                  />
                </Box>
              </Box>
            </Touchable>
          )}
        </Box>

      {/* Message Limit Banner (warning/blocked states only) */}
      <MessageLimitBanner
        messageCount={weeklyMessageCount}
        messageLimit={weeklyMessageLimit}
        isPremium={isPremium}
      />

      {/* Suggested Questions (shown when no messages) */}
      <SuggestedQuestions
        onSelect={onSuggestedQuestion}
        visible={showSuggestions}
      />

      {/* Chat Messages */}
      <GiftedChat
        messagesContainerRef={messagesListRef}
        // The screen's KeyboardAvoidingView already moves the list and the input bar (which lives
        // outside GiftedChat); a second avoider inside GiftedChat pushed the list off screen.
        keyboardAvoidingViewProps={{ enabled: false }}
        messages={giftedMessages}
        user={{ _id: CURRENT_USER_ID }}
        renderMessage={(props) => (
          <Message
            {...props}
            containerStyle={{
              left: {
                maxWidth: '94%',
                marginLeft: 4,
              },
              right: {
                maxWidth: '85%',
                marginRight: 4,
              },
            }}
          />
        )}
        renderBubble={(props) => (
          <ChatBubble
            {...props}
            isLatest={props.currentMessage?._id === giftedMessages[0]?._id}
            onQuestionPress={canSendMessage ? onSuggestedQuestion : undefined}
            onLongPressAt={onLongPressMessage}
            onConfirmProposals={handleConfirmProposals}
            onDismissProposals={handleDismissProposals}
            onReport={reportResponse}
          />
        )}
        renderFooter={renderFooter}
        renderChatEmpty={renderEmpty}
        renderInputToolbar={() => null}
        isInverted={true}
        listProps={{
          contentContainerStyle:
            messages.length === 0
              ? { flexGrow: 1, justifyContent: 'center' }
              : { paddingTop: 8, paddingBottom: 16 },
          onContentSizeChange: () => {
            // Reply (or error) replaced the thinking bubble: index 0 is the reply, index 1 the user's message.
            if (!scrollToReplyRef.current || giftedMessages.length < 2 || giftedMessages[0].pending) return;
            scrollToReplyRef.current = false;
            // Next frame, so the reply cell's layout is measured. viewPosition 1 = top edge of the
            // viewport in an inverted list; RN clamps to the bottom when the reply is short.
            requestAnimationFrame(() => {
              messagesListRef.current?.scrollToIndex({ index: 1, viewPosition: 1, animated: false });
            });
          },
          onScrollToIndexFailed: ({ index, averageItemLength }) => {
            messagesListRef.current?.scrollToOffset({
              offset: Math.max(0, index * averageItemLength),
              animated: true,
            });
          },
        }}
        minInputToolbarHeight={0}
        renderAvatar={null}
      />

      <MessageActionMenu
        target={messageAction}
        actions={messageActions}
        onClose={() => setMessageAction(null)}
      />

      {/* Custom Input Bar */}
      {/* iOS native tabs report the tab bar inside insets.bottom; Android's JS tab bar doesn't. */}
      <Box style={{ paddingBottom: Platform.OS === 'ios' ? insets.bottom + 8 : Math.max(insets.bottom, 12) + 80 }}>
        <ChatInputBar
          text={inputText}
          onChangeText={setInputText}
          onSend={onSend}
          disabled={!canSendMessage}
          isSending={isStreaming}
          inputRef={inputRef}
          isEditing={isEditing}
          onCancelEdit={cancelEdit}
          imagePreviewUri={pendingImage?.uri ?? null}
          onPickImage={onPickImage}
          onRemoveImage={() => setPendingImage(null)}
        />
      </Box>

      {/* Chat List Modal */}
      <Modal
        visible={isChatListVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setChatListVisible(false)}
      >
        <Box flex={1} backgroundColor="overlay" justifyContent="flex-end">
          <Box 
            backgroundColor="mainBackground" 
            borderTopLeftRadius="xl" 
            borderTopRightRadius="xl"
            padding="m"
            paddingBottom="2xl"
            style={{ maxHeight: '80%' }}
          >
            <Box flexDirection="row" justifyContent="space-between" alignItems="center" marginBottom="l">
              <Text variant="h2">Previous Chats</Text>
              <CloseButton
                onPress={() => setChatListVisible(false)}
                accessibilityLabel="Close previous chats"
              />
            </Box>

            <TouchableOpacity 
              onPress={() => {
                setActiveChatId(null);
                setChatListVisible(false);
              }}
            >
              <Box 
                flexDirection="row" 
                alignItems="center" 
                padding="m" 
                backgroundColor="primaryLight" 
                borderRadius="m"
                marginBottom="m"
              >
                <PlusIcon size={24} color={theme.colors.primary} weight="bold" />
                <Text variant="body" color="primaryDark" marginLeft="s" weight="semibold">
                  Start New Chat
                </Text>
              </Box>
            </TouchableOpacity>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
              {chats.length === 0 && isChatsError ? (
                <Box alignItems="center" paddingVertical="xl" paddingHorizontal="m">
                  <Text variant="body" color="textPrimary" textAlign="center" marginBottom="m">
                    Your chats could not be loaded. Check your connection and try again.
                  </Text>
                  <Button title="Try Again" onPress={() => refetchChats()} variant="outline" size="sm" />
                </Box>
              ) : chats.length === 0 ? (
                <Box alignItems="center" justifyContent="center" paddingVertical="xl" paddingHorizontal="m">
                  <Box
                    width={56}
                    height={56}
                    borderRadius="full"
                    backgroundColor="primaryLight"
                    alignItems="center"
                    justifyContent="center"
                    marginBottom="m"
                  >
                    <ChatsCircleIcon size={28} color={theme.colors.primary} />
                  </Box>
                  <Text variant="body" weight="semibold" color="textPrimary" textAlign="center">
                    No Previous Chats Yet
                  </Text>
                  <Text variant="bodySmall" color="textMuted" textAlign="center" marginTop="xs">
                    Your conversations with NurtureAI are saved here so you can revisit them anytime.
                  </Text>
                </Box>
              ) : (
                chats.map((chat) => {
                  const isActive = activeChatId === chat.id;
                  const chatDate = new Date(chat.created_at);
                  const isToday = new Date().toDateString() === chatDate.toDateString();
                  const timeFormatted = chatDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                  const dateFormatted = isToday ? `Today · ${timeFormatted}` : `${chatDate.toLocaleDateString()} · ${timeFormatted}`;

                  return (
                    <Box
                      key={chat.id}
                      flexDirection="row"
                      alignItems="center"
                      justifyContent="space-between"
                      paddingVertical="s"
                      paddingHorizontal="m"
                      marginBottom="xs"
                      borderRadius="m"
                      backgroundColor={isActive ? 'surfaceElevated' : 'transparent'}
                      borderWidth={isActive ? 1 : 0}
                      borderColor="borderFocused"
                    >
                      <TouchableOpacity
                        style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
                        onPress={() => {
                          setActiveChatId(chat.id);
                          setChatListVisible(false);
                        }}
                      >
                        <Box
                          width={38}
                          height={38}
                          borderRadius="full"
                          backgroundColor={isActive ? 'primaryLight' : 'inputBackground'}
                          alignItems="center"
                          justifyContent="center"
                          marginRight="m"
                        >
                          <ChatCircleDotsIcon
                            size={18}
                            color={isActive ? theme.colors.primaryDark : theme.colors.textMuted}
                          />
                        </Box>

                        <Box flex={1} marginRight="s">
                          <Box flexDirection="row" alignItems="center">
                            <Text
                              variant="body"
                              weight={isActive ? 'semibold' : 'medium'}
                              color={isActive ? 'primary' : 'textPrimary'}
                              numberOfLines={1}
                              style={{ flexShrink: 1 }}
                            >
                              {chat.title}
                            </Text>
                            {isActive && (
                              <Box
                                backgroundColor="primaryLight"
                                paddingHorizontal="xs"
                                paddingVertical="0"
                                borderRadius="s"
                                marginLeft="xs"
                              >
                                <Text variant="micro" weight="bold" color="primaryDark">
                                  Active
                                </Text>
                              </Box>
                            )}
                          </Box>
                          <Text variant="caption" color="textMuted" marginTop="xs">
                            {dateFormatted}
                          </Text>
                        </Box>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => {
                          Alert.alert(
                            'Delete Chat',
                            'Are you sure you want to delete this chat session? This cannot be undone.',
                            [
                              { text: 'Cancel', style: 'cancel' },
                              {
                                text: 'Delete',
                                style: 'destructive',
                                onPress: async () => {
                                  try {
                                    await deleteChat(chat.id);
                                    if (activeChatId === chat.id) {
                                      setActiveChatId(null);
                                    }
                                  } catch (err) {
                                    console.warn('Failed to delete chat:', err);
                                    Alert.alert('Not deleted', 'Check your connection and try again.');
                                  }
                                },
                              },
                            ]
                          );
                        }}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        style={{ padding: 4 }}
                        accessibilityRole="button"
                        accessibilityLabel={`Delete chat ${chat.title}`}
                      >
                        <TrashIcon size={18} color={theme.colors.textMuted} />
                      </TouchableOpacity>
                    </Box>
                  );
                })
              )}
            </ScrollView>
          </Box>
        </Box>
      </Modal>

      {/* Persistent AI Memory & Notes Modal */}
      <UserMemoryModal
        isVisible={isMemoryModalVisible}
        onClose={() => setMemoryModalVisible(false)}
        userMemory={userMemory}
        onSaveMemory={updateUserMemory}
        isSaving={isUpdatingMemory}
        loadFailed={isMemoryError}
        onRetry={refetchMemory}
      />
    </Box>
  </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    // gifted-chat renders the empty state inside the flipped list without flipping it back.
    transform: [{ scaleY: -1 }],
  },
});
