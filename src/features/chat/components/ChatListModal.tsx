import React from 'react';
import { Alert, ScrollView, TouchableOpacity } from 'react-native';
import { useTheme } from '@shopify/restyle';
import { ChatCircleDotsIcon, PlusIcon, TrashIcon } from 'phosphor-react-native';
import { Box, Text } from '@/theme/restyleComponents';
import { Button } from '@/components/ui/Button';
import { Touchable } from '@/components/primitives/Touchable';
import { type Theme } from '@/theme/theme';
import { ChatSheet } from './ChatSheet';

interface ChatListModalProps {
  isVisible: boolean;
  onClose: () => void;
  chats: { id: string; title: string; created_at: string }[];
  activeChatId: string | null;
  loadFailed: boolean;
  onRetry: () => unknown;
  /** `null` starts a new chat. */
  onSelect: (chatId: string | null) => void;
  onDelete: (chatId: string) => Promise<unknown>;
}

function formatChatDate(createdAt: string): string {
  const date = new Date(createdAt);
  const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const isToday = date.toDateString() === new Date().toDateString();
  return `${isToday ? 'Today' : date.toLocaleDateString()} · ${time}`;
}

export function ChatListModal({
  isVisible,
  onClose,
  chats,
  activeChatId,
  loadFailed,
  onRetry,
  onSelect,
  onDelete,
}: ChatListModalProps) {
  const theme = useTheme<Theme>();

  function select(chatId: string | null) {
    onSelect(chatId);
    onClose();
  }

  function confirmDelete(chatId: string) {
    Alert.alert('Delete Chat', 'Are you sure you want to delete this chat session? This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await onDelete(chatId);
          } catch (err) {
            console.warn('Failed to delete chat:', err);
            Alert.alert('Not deleted', 'Check your connection and try again.');
          }
        },
      },
    ]);
  }

  return (
    <ChatSheet isVisible={isVisible} onClose={onClose} title="Previous Chats" closeLabel="Close previous chats">
      <Box padding="m" paddingBottom="s">
        <Touchable onPress={() => select(null)} accessibilityLabel="Start New Chat">
          <Box
            flexDirection="row"
            alignItems="center"
            gap="s"
            minHeight={54}
            paddingHorizontal="m"
            borderRadius="l"
            borderWidth={1}
            borderColor="border"
          >
            <PlusIcon size={22} color={theme.colors.textSecondary} />
            <Text variant="body" weight="medium" color="textSecondary">
              Start New Chat
            </Text>
          </Box>
        </Touchable>
      </Box>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 4 }}>
        {chats.length === 0 && loadFailed ? (
          <Box alignItems="center" paddingVertical="xl" paddingHorizontal="m">
            <Text variant="body" color="textPrimary" textAlign="center" marginBottom="m">
              Your chats could not be loaded. Check your connection and try again.
            </Text>
            <Button title="Try Again" onPress={() => onRetry()} variant="outline" size="sm" />
          </Box>
        ) : chats.length === 0 ? (
          <Box alignItems="center" paddingVertical="xl" paddingHorizontal="m">
            <Text variant="body" weight="semibold" color="textPrimary" textAlign="center">
              No Previous Chats Yet
            </Text>
            <Text variant="bodySmall" color="textMuted" textAlign="center" marginTop="xs">
              Your conversations with NurtureAI are saved here so you can revisit them anytime.
            </Text>
          </Box>
        ) : (
          chats.map((chat) => {
            const isActive = chat.id === activeChatId;
            const date = formatChatDate(chat.created_at);
            return (
              <Box
                key={chat.id}
                flexDirection="row"
                alignItems="center"
                paddingHorizontal="m"
                borderRadius="l"
                backgroundColor={isActive ? 'mainBackground' : 'transparent'}
              >
                <TouchableOpacity
                  onPress={() => select(chat.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${chat.title}, ${date}`}
                  accessibilityState={{ selected: isActive }}
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}
                >
                  <Box
                    width={38}
                    height={38}
                    borderRadius="full"
                    backgroundColor={isActive ? 'primaryLight' : 'warmSurfaceSoft'}
                    alignItems="center"
                    justifyContent="center"
                  >
                    <ChatCircleDotsIcon size={18} color={isActive ? theme.colors.primary : theme.colors.textMuted} />
                  </Box>
                  <Box flex={1}>
                    <Box flexDirection="row" alignItems="center" gap="s">
                      <Text
                        variant="body"
                        weight={isActive ? 'semibold' : 'regular'}
                        color="textPrimary"
                        numberOfLines={1}
                        style={{ flexShrink: 1 }}
                      >
                        {chat.title}
                      </Text>
                      {isActive && <Box width={6} height={6} borderRadius="full" backgroundColor="primary" />}
                    </Box>
                    <Text variant="caption" weight="regular" color="textMuted">
                      {date}
                    </Text>
                  </Box>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => confirmDelete(chat.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete chat ${chat.title}`}
                  style={{ width: 44, height: 44, marginRight: -12, alignItems: 'center', justifyContent: 'center' }}
                >
                  <TrashIcon size={18} color={theme.colors.textMuted} />
                </TouchableOpacity>
              </Box>
            );
          })
        )}
      </ScrollView>
    </ChatSheet>
  );
}
