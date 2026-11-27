import React from 'react';
import { View, StyleSheet, Text as RNText, TouchableOpacity, Alert } from 'react-native';
import { Bubble, type BubbleProps, type IMessage } from 'react-native-gifted-chat';
import { useTheme } from '@shopify/restyle';
import { type Theme } from '@/theme/theme';
import { FlagIcon, SparkleIcon, WrenchIcon } from 'phosphor-react-native';
import { MarkdownMessage } from './MarkdownMessage';

/**
 * Custom chat bubble that renders blush pink for user and gray/white for AI with Markdown support
 * and a minimal tool call hint pill above AI responses.
 */
export function ChatBubble(props: BubbleProps<IMessage>) {
  const theme = useTheme<Theme>();
  const toolHint = (props.currentMessage as any)?.toolCallHint;
  const isAI = props.currentMessage?.user?._id !== 'current-user';
  const isMemoryHint = toolHint?.toLowerCase().includes('memory') || toolHint?.toLowerCase().includes('notes');

  return (
    <View
      style={{ flexShrink: 1, maxWidth: '100%', alignItems: isAI ? 'flex-start' : 'flex-end' }}
    >
      {isAI && !!toolHint && (
        <View
          style={[
            styles.hintPill,
            isMemoryHint && {
              backgroundColor: theme.colors.primaryLight || '#FED7E2',
              borderColor: 'rgba(213, 63, 140, 0.2)',
              borderWidth: 1,
            },
          ]}
        >
          {isMemoryHint ? (
            <SparkleIcon
              size={11}
              color={theme.colors.primaryDark || '#D53F8C'}
              weight="fill"
              style={{ marginRight: 4 }}
            />
          ) : (
            <WrenchIcon
              size={11}
              color={theme.colors.textMuted}
              style={{ marginRight: 4 }}
            />
          )}
          <RNText
            style={[
              styles.hintText,
              { color: isMemoryHint ? (theme.colors.primaryDark || '#D53F8C') : theme.colors.textMuted },
            ]}
          >
            {toolHint}
          </RNText>
        </View>
      )}
      <Bubble
        {...props}
        renderMessageText={(messageProps) => (
          <MarkdownMessage
            text={messageProps.currentMessage?.text || ''}
            isUser={messageProps.currentMessage?.user?._id === 'current-user'}
          />
        )}
        wrapperStyle={{
          left: {
            backgroundColor: theme.colors.chatBubbleAI,
            borderRadius: 20,
            borderBottomLeftRadius: 6,
            paddingVertical: 4,
            paddingHorizontal: 4,
            marginBottom: 6,
            maxWidth: '100%',
            borderWidth: 1,
            borderColor: theme.colors.border,
            shadowColor: theme.colors.shadow,
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.04,
            shadowRadius: 6,
            elevation: 1,
          },
          right: {
            backgroundColor: theme.colors.chatBubbleUser,
            borderRadius: 20,
            borderBottomRightRadius: 6,
            paddingVertical: 4,
            paddingHorizontal: 4,
            marginBottom: 6,
            maxWidth: '100%',
            shadowColor: theme.colors.shadow,
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.04,
            shadowRadius: 6,
            elevation: 1,
          },
        }}
      />
      {isAI && (
        <View style={styles.aiFooterRow}>
          <RNText style={[styles.aiFooterText, { color: theme.colors.textMuted }]}>
            AI-generated • Informational only
          </RNText>
          <TouchableOpacity
            onPress={() =>
              Alert.alert(
                'Report AI Response',
                'Thank you for flagging this response. If you have urgent symptoms or medical concerns, please contact your healthcare provider or emergency services immediately.',
                [{ text: 'OK' }]
              )
            }
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            style={styles.reportButton}
            accessibilityLabel="Report inaccurate or unsafe AI response"
          >
            <FlagIcon size={11} color={theme.colors.textMuted} />
            <RNText style={[styles.aiFooterText, { color: theme.colors.textMuted, marginLeft: 3 }]}>
              Report
            </RNText>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  aiFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginLeft: 8,
    marginBottom: 4,
  },
  aiFooterText: {
    fontSize: 10,
    fontFamily: 'Inter_400Regular',
  },
  reportButton: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  hintPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(0, 0, 0, 0.04)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    marginBottom: 4,
    marginLeft: 6,
  },
  hintText: {
    fontSize: 11,
    fontFamily: 'Inter_400Regular',
    fontWeight: '600',
  },
});
