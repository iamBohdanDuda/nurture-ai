import React, { useRef } from 'react';
import { View, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { Bubble, Time, type BubbleProps, type IMessage } from 'react-native-gifted-chat';
import { useTheme } from '@shopify/restyle';
import { Text } from '@/theme/restyleComponents';
import appTheme, { type Theme } from '@/theme/theme';
import { FlagIcon, SparkleIcon, WrenchIcon } from 'phosphor-react-native';
import { MarkdownMessage } from './MarkdownMessage';
import { MessageSuggestions } from './MessageSuggestions';
import { HealthLogProposalCard } from './HealthLogProposalCard';
import { type BubbleRect } from './MessageActionMenu';
import { TypingIndicator } from './TypingIndicator';
import { type HealthLogProposal } from '@/types/database';

type ChatBubbleProps = BubbleProps<IMessage> & {
  isLatest?: boolean;
  onQuestionPress?: (question: string) => void;
  /** Long-press with the bubble's window bounds, for placing the action menu next to it. */
  onLongPressAt?: (message: IMessage, rect: BubbleRect) => void;
  onConfirmProposals?: (proposals: HealthLogProposal[]) => Promise<void>;
  onDismissProposals?: (proposals: HealthLogProposal[]) => Promise<void>;
  onReport: (messageId: string, content: string) => Promise<void>;
};

/**
 * Custom chat bubble that renders blush pink for user and gray/white for AI with Markdown support,
 * a minimal tool call hint pill above AI responses, and follow-up questions under the newest reply.
 */
export function ChatBubble({
  isLatest,
  onQuestionPress,
  onLongPressAt,
  onConfirmProposals,
  onDismissProposals,
  onReport,
  ...props
}: ChatBubbleProps) {
  const theme = useTheme<Theme>();
  const bubbleRef = useRef<React.ComponentRef<typeof View>>(null);
  if (props.currentMessage?.pending) {
    return <TypingIndicator isVisible />;
  }

  const toolHint = (props.currentMessage as any)?.toolCallHint;
  const rawQuestions = (props.currentMessage as any)?.suggestedQuestions;
  const questions = Array.isArray(rawQuestions) ? (rawQuestions as string[]) : [];
  const rawProposals = (props.currentMessage as any)?.proposedLogs;
  const proposedLogs = Array.isArray(rawProposals) ? (rawProposals as HealthLogProposal[]) : [];
  const isAI = props.currentMessage?.user?._id !== 'current-user';
  const confirmReport = () => {
    const { _id, text } = props.currentMessage;
    Alert.alert(
      'Report this reply?',
      'Its text will be saved for our safety review and kept until you delete your account. If you have urgent symptoms or medical concerns, contact your healthcare provider or emergency services now.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Report',
          onPress: () =>
            onReport(String(_id), text).then(
              () => Alert.alert('Report saved', 'Thank you for helping keep NurtureAI safe.'),
              () => Alert.alert('Not reported', 'Check your connection and try again.')
            ),
        },
      ]
    );
  };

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
              backgroundColor: theme.colors.primaryLight,
              borderColor: theme.colors.border,
              borderWidth: 1,
            },
          ]}
        >
          {isMemoryHint ? (
            <SparkleIcon
              size={11}
              color={theme.colors.primaryDark}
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
          <Text
            variant="micro"
            weight="semibold"
            style={{ color: isMemoryHint ? theme.colors.primaryDark : theme.colors.textMuted }}
          >
            {toolHint}
          </Text>
        </View>
      )}
      <View ref={bubbleRef} collapsable={false} style={{ maxWidth: '100%' }}>
      <Bubble
        {...props}
        onLongPressMessage={(_context, message) =>
          bubbleRef.current?.measureInWindow((x, y, width, height) =>
            onLongPressAt?.(message as IMessage, { x, y, width, height })
          )
        }
        renderMessageText={(messageProps) => (
          <MarkdownMessage
            text={messageProps.currentMessage?.text || ''}
            isUser={messageProps.currentMessage?.user?._id === 'current-user'}
          />
        )}
        renderTime={(timeProps) => (
          <Time
            {...timeProps}
            timeTextStyle={{
              left: { color: theme.colors.textMuted },
              right: { color: theme.colors.black },
            }}
          />
        )}
        wrapperStyle={{
          left: {
            backgroundColor: theme.colors.chatBubbleAI,
            borderRadius: 20,
            borderBottomLeftRadius: 6,
            paddingVertical: 6,
            paddingHorizontal: 8,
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
            paddingVertical: 6,
            paddingHorizontal: 8,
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
      </View>
      {isAI && onConfirmProposals && onDismissProposals && proposedLogs.length > 0 && (
        <HealthLogProposalCard
          proposals={proposedLogs}
          onConfirm={onConfirmProposals}
          onDismiss={onDismissProposals}
        />
      )}
      {isAI && (
        <View style={styles.aiFooterRow}>
          <Text variant="micro" weight="regular" color="textMuted">
            AI-generated • Informational only
          </Text>
          <TouchableOpacity
            onPress={confirmReport}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            style={styles.reportButton}
            accessibilityRole="button"
            accessibilityLabel="Report inaccurate or unsafe AI response"
          >
            <FlagIcon size={11} color={theme.colors.textMuted} />
            <Text variant="micro" weight="regular" color="textMuted" style={{ marginLeft: 3 }}>
              Report
            </Text>
          </TouchableOpacity>
        </View>
      )}
      {isAI && isLatest && !!onQuestionPress && (
        <MessageSuggestions questions={questions} onSelect={onQuestionPress} />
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
  reportButton: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  hintPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: appTheme.colors.tintSubtle,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    marginBottom: 4,
    marginLeft: 6,
  },
});
