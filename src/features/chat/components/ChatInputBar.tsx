import React from 'react';
import { View, StyleSheet, TextInput, Pressable } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@shopify/restyle';
import { ArrowUpIcon, ImageIcon, PencilSimpleIcon, XIcon } from 'phosphor-react-native';
import { Text } from '@/theme/restyleComponents';
import appTheme, { type Theme, GRADIENTS } from '@/theme/theme';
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
      <View style={styles.row}>
        <View style={[styles.surface, styles.pill]}>
          <TextInput
            ref={inputRef}
            value={text}
            onChangeText={onChangeText}
            placeholder={disabled ? 'Message limit reached' : 'Ask me anything...'}
            placeholderTextColor={theme.colors.inputPlaceholder}
            editable={!disabled}
            multiline
            maxLength={2000}
            accessibilityLabel="Message"
            style={[styles.textInput, inputTextStyle, { color: theme.colors.textPrimary }]}
          />
          <Pressable
            onPress={onSend}
            disabled={!canSend}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel="Send message"
            accessibilityState={{ disabled: !canSend, busy: isSending }}
          >
            <LinearGradient
              colors={canSend ? GRADIENTS.companion : [theme.colors.border, theme.colors.border]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.sendButton}
            >
              <ArrowUpIcon size={20} color={canSend ? theme.colors.textInverse : theme.colors.textMuted} />
            </LinearGradient>
          </Pressable>
        </View>
        {/* Attached images are sent transiently to the chat model and never persisted. */}
        {onPickImage && !isEditing && (
          <Pressable
            onPress={onPickImage}
            disabled={disabled || isSending}
            accessibilityRole="button"
            accessibilityLabel="Attach image"
            accessibilityState={{ disabled: disabled || isSending }}
            style={[styles.surface, styles.attachButton]}
          >
            <ImageIcon size={24} color={disabled || isSending ? theme.colors.textMuted : theme.colors.primary} />
          </Pressable>
        )}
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
  container: {
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
  },
  surface: {
    minHeight: 50,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: appTheme.colors.border,
    backgroundColor: appTheme.colors.surfaceElevated,
    shadowColor: appTheme.colors.shadow,
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 2,
  },
  pill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: 4,
  },
  // Centred while it is one line; the send button stays at the bottom as the text grows.
  textInput: {
    flex: 1,
    alignSelf: 'center',
    maxHeight: 120,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 8,
    textAlignVertical: 'center',
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachButton: {
    width: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
