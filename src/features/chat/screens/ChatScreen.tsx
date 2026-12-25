import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { View, StyleSheet, ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Platform, Pressable, type TextInput } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { GiftedChat, Message, type IMessage } from 'react-native-gifted-chat';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@shopify/restyle';
import { router } from 'expo-router';
import { Box, Text } from '@/theme/restyleComponents';
import { Button } from '@/components/ui/Button';
import { Touchable } from '@/components/primitives/Touchable';
import { ChatBubble } from '../components/ChatBubble';
import { ChatInputBar } from '../components/ChatInputBar';
import { ChatListModal } from '../components/ChatListModal';
import { CompanionAvatar } from '../components/CompanionAvatar';
import { SuggestedQuestions } from '../components/SuggestedQuestions';
import { MessageActionMenu, type BubbleRect, type MessageMenuAction, type MessageMenuTarget } from '../components/MessageActionMenu';
import { MessageLimitCard } from '../components/MessageLimitCard';
import { UserMemoryModal } from '../components/UserMemoryModal';
import { useChat } from '../hooks/useChat';
import { stripImageMarker } from '../utils/messageContent';
import { type Theme, GRADIENTS } from '@/theme/theme';
import { type ChatMessageUI } from '@/types/common';
import { ArrowsClockwiseIcon, BrainIcon, ClockIcon, CopyIcon, PencilSimpleIcon, PlusIcon, type Icon } from 'phosphor-react-native';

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

function HeaderButton({
  icon: IconComponent,
  label,
  color = 'textSecondary',
  onPress,
}: {
  icon: Icon;
  label: string;
  color?: 'primary' | 'textSecondary';
  onPress: () => void;
}) {
  const theme = useTheme<Theme>();
  return (
    <Touchable
      onPress={onPress}
      activeScale={0.92}
      hitSlop={{ top: 5, bottom: 5, left: 2, right: 2 }}
      accessibilityLabel={label}
    >
      <Box
        width={34}
        height={34}
        borderRadius="full"
        backgroundColor="surfaceElevated"
        borderWidth={1}
        borderColor="border"
        alignItems="center"
        justifyContent="center"
        style={{
          shadowColor: theme.colors.shadow,
          shadowOpacity: 0.1,
          shadowOffset: { width: 0, height: 3 },
          shadowRadius: 6,
          elevation: 2,
        }}
      >
        <IconComponent size={18} color={theme.colors[color]} />
      </Box>
    </Touchable>
  );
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
  const [isKeyboardOpen, setKeyboardOpen] = useState(false);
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

  useEffect(() => {
    const isIOS = Platform.OS === 'ios';
    const show = Keyboard.addListener(isIOS ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener(isIOS ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const startNewChat = useCallback(() => {
    setActiveChatId(null);
    cancelEdit();
  }, [setActiveChatId, cancelEdit]);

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
      <View style={styles.greeting}>
        <SuggestedQuestions onSelect={canSendMessage ? onSuggestedQuestion : undefined} />
      </View>
    );
  }, [isLoadingHistory, isHistoryError, refetchHistory, canSendMessage, onSuggestedQuestion, theme.colors.primary]);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      // The input bar already pads by insets.bottom (tab bar + home indicator), which the keyboard
      // covers; without this the bar floats that far above the keyboard.
      keyboardVerticalOffset={Platform.OS === 'ios' ? -insets.bottom : 0}
    >
    <Box flex={1} backgroundColor="mainBackground">
      <LinearGradient
        colors={GRADIENTS.chatHeader}
        style={[styles.headerGradient, { height: insets.top + 113 }]}
        pointerEvents="none"
      />
      <Box style={{ paddingTop: Math.max(insets.top + 12, 20), paddingBottom: 12, paddingHorizontal: 14 }}>
        <Box flexDirection="row" alignItems="center" gap="s">
          <CompanionAvatar />
          <Box flex={1}>
            <Text variant="body" color="textPrimary" weight="bold" numberOfLines={1}>
              Nurture Companion
            </Text>
            <Box flexDirection="row" alignItems="center" gap="xs">
              <Box
                width={7}
                height={7}
                borderRadius="full"
                backgroundColor={isStreaming ? 'warning' : 'success'}
              />
              <Text variant="micro" weight="regular" color="textSecondary" numberOfLines={2} style={{ flexShrink: 1 }}>
                {isStreaming ? 'Thinking...' : 'AI Wellness Companion • Not Medical Advice'}
              </Text>
            </Box>
          </Box>
          <Box flexDirection="row" style={{ gap: 5 }}>
            <HeaderButton icon={PlusIcon} label="Start New Chat" onPress={startNewChat} />
            <HeaderButton
              icon={BrainIcon}
              label="View AI Memory Notes"
              color="primary"
              onPress={() => setMemoryModalVisible(true)}
            />
            <HeaderButton icon={ClockIcon} label="Open Previous Chats" onPress={() => setChatListVisible(true)} />
          </Box>
        </Box>

        {!isPremium && <MessageLimitCard messageCount={weeklyMessageCount} messageLimit={weeklyMessageLimit} />}
      </Box>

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
                marginLeft: 14,
              },
              right: {
                maxWidth: '85%',
                marginRight: 8,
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
        renderChatEmpty={renderEmpty}
        renderInputToolbar={() => null}
        isInverted={true}
        listProps={{
          contentContainerStyle:
            messages.length === 0
              ? { flexGrow: 1 }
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

      {/* iOS native tabs report the tab bar inside insets.bottom; Android's JS tab bar doesn't. */}
      <Box style={{ paddingBottom: Platform.OS === 'ios' ? insets.bottom + (isKeyboardOpen ? 8 : 18) : Math.max(insets.bottom, 12) + 80 }}>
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
        {!isKeyboardOpen && (
          <Pressable
            onPress={() => router.push('/(modals)/legal?doc=disclaimer')}
            accessibilityRole="link"
            style={{ paddingHorizontal: 24, paddingTop: 12 }}
          >
            <Text variant="caption" weight="regular" color="textMuted">
              Informational AI only—not medical advice. For emergencies or urgent symptoms, contact your OB-GYN or emergency services.{' '}
              <Text variant="caption" weight="regular" color="primary" style={{ textDecorationLine: 'underline' }}>
                Disclaimer
              </Text>
            </Text>
          </Pressable>
        )}
      </Box>

      <ChatListModal
        isVisible={isChatListVisible}
        onClose={() => setChatListVisible(false)}
        chats={chats}
        activeChatId={activeChatId}
        loadFailed={isChatsError}
        onRetry={refetchChats}
        onSelect={(chatId) => (chatId ? setActiveChatId(chatId) : startNewChat())}
        onDelete={async (chatId) => {
          await deleteChat(chatId);
          if (activeChatId === chatId) setActiveChatId(null);
        }}
      />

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
  greeting: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 14,
    paddingVertical: 16,
    transform: [{ scaleY: -1 }],
  },
  headerGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
});
