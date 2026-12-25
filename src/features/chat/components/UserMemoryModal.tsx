import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, TextInput } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@shopify/restyle';
import { BookmarkSimpleIcon, CheckIcon, InfoIcon, NotePencilIcon, PencilSimpleIcon, SparkleIcon, TrashIcon, XIcon } from 'phosphor-react-native';
import { Box, Text } from '@/theme/restyleComponents';
import { Button } from '@/components/ui/Button';
import { type Theme, GRADIENTS } from '@/theme/theme';
import { TYPE_SCALE } from '@/theme/typography';
import { ChatSheet } from './ChatSheet';
import { MarkdownMessage } from './MarkdownMessage';

const NO_NOTES = 'No notes recorded yet.';

interface UserMemoryModalProps {
  isVisible: boolean;
  onClose: () => void;
  userMemory: string;
  onSaveMemory: (newMemory: string) => Promise<any>;
  isSaving?: boolean;
  loadFailed: boolean;
  onRetry: () => unknown;
}

export function UserMemoryModal({
  isVisible,
  onClose,
  userMemory,
  onSaveMemory,
  isSaving = false,
  loadFailed,
  onRetry,
}: UserMemoryModalProps) {
  const theme = useTheme<Theme>();
  const [isEditing, setIsEditing] = useState(false);
  const [editedText, setEditedText] = useState('');

  const isEmpty = ['', 'No history yet.', NO_NOTES].includes((userMemory ?? '').trim());

  useEffect(() => {
    if (!isVisible) setIsEditing(false);
  }, [isVisible]);

  function startEditing() {
    setEditedText(isEmpty ? '' : userMemory);
    setIsEditing(true);
  }

  async function save() {
    try {
      await onSaveMemory(editedText.trim() || NO_NOTES);
      setIsEditing(false);
      Alert.alert('Saved', 'AI memory notes updated successfully.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not save memory notes.');
    }
  }

  function confirmClear() {
    Alert.alert(
      'Clear AI Memory',
      'Are you sure you want to erase all notes NurtureAI has remembered about you? This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear All',
          style: 'destructive',
          onPress: async () => {
            try {
              await onSaveMemory(NO_NOTES);
            } catch {
              Alert.alert('Error', 'Failed to clear memory.');
            }
          },
        },
      ]
    );
  }

  const footer = isEditing ? (
    <>
      <Box flex={4}>
        <Button
          title="Save"
          onPress={save}
          loading={isSaving}
          variant="outline"
          size="sm"
          icon={<CheckIcon size={16} color={theme.colors.primary} weight="bold" />}
        />
      </Box>
      <Box flex={3}>
        <Button
          title="Cancel"
          onPress={() => setIsEditing(false)}
          disabled={isSaving}
          variant="dangerSoft"
          size="sm"
          icon={<XIcon size={16} color={isSaving ? theme.colors.textMuted : theme.colors.error} weight="bold" />}
        />
      </Box>
    </>
  ) : !loadFailed && !isEmpty ? (
    <>
      <Box flex={4}>
        <Button
          title="Edit Notes"
          onPress={startEditing}
          variant="outline"
          size="sm"
          icon={<PencilSimpleIcon size={16} color={theme.colors.primary} weight="fill" />}
        />
      </Box>
      <Box flex={3}>
        <Button
          title="Clear Memory"
          onPress={confirmClear}
          variant="dangerSoft"
          size="sm"
          icon={<TrashIcon size={16} color={theme.colors.error} />}
        />
      </Box>
    </>
  ) : null;

  return (
    <ChatSheet
      isVisible={isVisible}
      onClose={onClose}
      closeLabel="Close AI memory and notes"
      title="AI Memory & Notes"
      subtitle="Personalized notes remembered across all chats"
      icon={
        <LinearGradient colors={GRADIENTS.companion} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.headerIcon}>
          <SparkleIcon size={18} color={theme.colors.textInverse} weight="fill" />
        </LinearGradient>
      }
      isTall={isEditing}
      footer={footer}
    >
      {isEditing ? (
        <Box flex={1} padding="m" paddingBottom="0">
          <TextInput
            value={editedText}
            onChangeText={setEditedText}
            autoFocus
            multiline
            accessibilityLabel="AI memory notes"
            placeholder={`## Profile\n- Due Date: ...\n\n## Medical & Safety\n- Allergies: ...\n\n## Preferences\n- Dietary: ...`}
            placeholderTextColor={theme.colors.inputPlaceholder}
            textAlignVertical="top"
            style={[
              styles.editor,
              {
                color: theme.colors.textPrimary,
                backgroundColor: theme.colors.surfaceElevated,
                borderColor: theme.colors.border,
              },
            ]}
          />
        </Box>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Box flexDirection="row" gap="s" padding="m" borderRadius="m" backgroundColor="mainBackground">
            <InfoIcon size={18} color={theme.colors.primary} />
            <Text variant="bodySmall" color="textSecondary" flex={1}>
              NurtureAI automatically remembers key facts from your chats (e.g. allergies, due date, conditions, dietary preferences). You can also edit them here anytime.
            </Text>
          </Box>

          {loadFailed ? (
            <Box alignItems="center" paddingVertical="l" paddingHorizontal="m">
              <Text variant="body" color="textPrimary" textAlign="center" marginBottom="m">
                Your notes could not be loaded. Check your connection and try again.
              </Text>
              <Button title="Try Again" onPress={() => onRetry()} variant="outline" size="sm" />
            </Box>
          ) : (
            <Box padding="m" borderRadius="l" borderWidth={1} borderColor="border">
              {isEmpty ? (
                <Box alignItems="center" paddingVertical="m">
                  <BookmarkSimpleIcon size={28} color={theme.colors.primary} />
                  <Text variant="h3" color="textPrimary" marginTop="s" marginBottom="xs">
                    No notes saved yet
                  </Text>
                  <Text variant="bodySmall" color="textMuted" textAlign="center" marginBottom="m">
                    As you talk with NurtureAI, important health facts, medications, and pregnancy preferences will be saved here automatically!
                  </Text>
                  <Button
                    title="Add Notes Manually"
                    onPress={startEditing}
                    size="sm"
                    icon={<NotePencilIcon size={16} color={theme.colors.textInverse} />}
                  />
                </Box>
              ) : (
                <MarkdownMessage text={userMemory} isUser={false} />
              )}
            </Box>
          )}
        </ScrollView>
      )}
    </ChatSheet>
  );
}

const styles = StyleSheet.create({
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: 16,
    gap: 12,
  },
  editor: {
    ...TYPE_SCALE.bodyCompact,
    flex: 1,
    borderWidth: 1,
    borderRadius: 20,
    padding: 16,
    paddingTop: 16,
  },
});
