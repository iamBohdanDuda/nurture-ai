import React from 'react';
import { View, StyleSheet, TextInput, Pressable } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@shopify/restyle';
import { ArrowUpIcon, ImagesIcon, PencilSimpleIcon, XIcon } from 'phosphor-react-native';
import { Text } from '@/theme/restyleComponents';
import { type Theme, GRADIENTS } from '@/theme/theme';
import { inputTextStyle } from '@/theme/typography';

interface ChatInputBarProps {
  text: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  disabled: boolean;
  isSending: boolean;
  inputRef?: React.Ref<React.ComponentRef<typeof TextInput>>;
  /** Editing an earlier message: shows a banner; sending resubmits it. */
  isEditing?: boolean;
  onCancelEdit?: () => void;
  imagePreviewUri?: string | null;
  onPickImage?: () => void;
  onRemoveImage?: () => void;
}

/**
 * Premium chat input bar with gradient send button.
 */
export function ChatInputBar({
  text,
  onChangeText,
  onSend,
  disabled,
  isSending,
  inputRef,
  isEditing,
  onCancelEdit,
  imagePreviewUri,
  onPickImage,
  onRemoveImage,
}: ChatInputBarProps) {
  const theme = useTheme<Theme>();
  const canSend = (text.trim().length > 0 || !!imagePreviewUri) && !isSending && !disabled;

  return (
    <Animated.View entering={FadeIn.duration(200)} style={styles.container}>
      {isEditing && (
        <View style={styles.editBanner}>
          <PencilSimpleIcon size={14} color={theme.colors.primary} />
          <Text variant="caption" weight="semibold" color="primary" flex={1}>Editing message</Text>
          <Pressable onPress={onCancelEdit} hitSlop={10} accessibilityRole="button" accessibilityLabel="Cancel editing">
            <XIcon size={16} color={theme.colors.textMuted} />
          </Pressable>
        </View>
      )}
      {!!imagePreviewUri && (
        <View style={styles.previewRow}>
          <Image source={{ uri: imagePreviewUri }} style={styles.previewImage} contentFit="cover" />
          <Text variant="caption" color="textMuted" flex={1} numberOfLines={2}>
            Image is analyzed once, then discarded. Only a placeholder is kept in chat.
          </Text>
          <Pressable onPress={onRemoveImage} hitSlop={10} accessibilityRole="button" accessibilityLabel="Remove attached image">
            <XIcon size={16} color={theme.colors.textMuted} />
          </Pressable>
        </View>
      )}
      <View
        style={[
          styles.inputRow,
          {
            backgroundColor: theme.colors.surfaceElevated,
            borderColor: theme.colors.border,
            borderWidth: 1,
            borderRadius: 28,
            shadowColor: theme.colors.shadow,
            shadowOpacity: 0.05,
            shadowOffset: { width: 0, height: 2 },
            shadowRadius: 10,
            elevation: 2,
          },
        ]}
      >
        {onPickImage && !isEditing && (
          <Pressable
            onPress={onPickImage}
            disabled={disabled || isSending}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Attach image"
            style={styles.attachButton}
          >
            <ImagesIcon
              size={22}
              color={disabled || isSending ? theme.colors.textMuted : theme.colors.primary}
            />
          </Pressable>
        )}
        {/* Attached images are sent transiently to the chat model and never persisted. */}
        <TextInput
          ref={inputRef}
          value={text}
          onChangeText={onChangeText}
          placeholder={
            disabled
              ? 'Message limit reached'
              : 'Ask me anything...'
          }
          placeholderTextColor={theme.colors.inputPlaceholder}
          editable={!disabled}
          multiline
          maxLength={2000}
          style={[
            styles.textInput,
            inputTextStyle,
            {
              color: theme.colors.textPrimary,
            },
          ]}
        />

        {/* Gradient send button */}
        <Pressable
          onPress={onSend}
          disabled={!canSend}
          style={styles.sendButtonContainer}
        >
          <View style={{ borderRadius: 20, overflow: 'hidden' }}>
            {canSend ? (
              <LinearGradient
                colors={GRADIENTS.primary}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.sendButton}
              >
                <ArrowUpIcon size={20} color={theme.colors.textInverse} weight="bold" />
              </LinearGradient>
            ) : (
              <View
                style={[
                  styles.sendButton,
                  { backgroundColor: theme.colors.border },
                ]}
              >
                <ArrowUpIcon
                  size={20}
                  color={theme.colors.textMuted}
                  weight="bold"
                />
              </View>
            )}
          </View>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  editBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingBottom: 6,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingBottom: 6,
  },
  previewImage: {
    width: 44,
    height: 44,
    borderRadius: 10,
  },
  attachButton: {
    paddingLeft: 8,
    paddingRight: 2,
    alignSelf: 'center',
  },
  container: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    paddingBottom: 4,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 4,
    minHeight: 52,
  },
  textInput: {
    flex: 1,
    maxHeight: 120,
    paddingLeft: 14,
    paddingRight: 8,
    paddingTop: 8,
    paddingBottom: 8,
    textAlignVertical: 'center',
    alignSelf: 'center',
  },
  sendButtonContainer: {
    marginLeft: 4,
    alignSelf: 'center',
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
