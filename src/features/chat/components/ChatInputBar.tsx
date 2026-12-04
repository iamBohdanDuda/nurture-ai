import React from 'react';
import { View, StyleSheet, TextInput, Pressable, Text } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@shopify/restyle';
import { ArrowUpIcon, PencilSimpleIcon, XIcon } from 'phosphor-react-native';
import { type Theme, GRADIENTS } from '@/theme/theme';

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
}: ChatInputBarProps) {
  const theme = useTheme<Theme>();
  const canSend = text.trim().length > 0 && !isSending && !disabled;

  return (
    <Animated.View entering={FadeIn.duration(200)} style={styles.container}>
      {isEditing && (
        <View style={styles.editBanner}>
          <PencilSimpleIcon size={14} color={theme.colors.primary} />
          <Text style={[styles.editText, { color: theme.colors.primary }]}>Editing message</Text>
          <Pressable onPress={onCancelEdit} hitSlop={10} accessibilityRole="button" accessibilityLabel="Cancel editing">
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
        {/* Text only: the chat model never receives images; meal photos go through the Meal Scanner */}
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
            {
              color: theme.colors.textPrimary,
              fontFamily: 'Inter_400Regular',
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
                <ArrowUpIcon size={20} color="#FFFFFF" weight="bold" />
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
  editText: {
    flex: 1,
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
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
    fontSize: 16,
    lineHeight: 20,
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
