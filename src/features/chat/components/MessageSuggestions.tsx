import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '@shopify/restyle';
import { Text } from '@/theme/restyleComponents';
import { type Theme } from '@/theme/theme';
import { ArrowBendDownRightIcon } from 'phosphor-react-native';

interface MessageSuggestionsProps {
  questions: string[];
  onSelect: (question: string) => void;
}

/** Follow-up question chips shown under the newest AI reply. */
export function MessageSuggestions({ questions, onSelect }: MessageSuggestionsProps) {
  const theme = useTheme<Theme>();
  if (!questions.length) return null;

  return (
    <View style={styles.list}>
      {questions.map((question) => (
        <TouchableOpacity
          key={question}
          onPress={() => onSelect(question)}
          activeOpacity={0.8}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={question}
          style={[
            styles.chip,
            { backgroundColor: theme.colors.warmSurfaceSoft, borderColor: theme.colors.border },
          ]}
        >
          <ArrowBendDownRightIcon size={14} color={theme.colors.primary} style={styles.icon} />
          <Text variant="bodySmall" weight="medium" color="textSecondary" style={styles.text}>
            {question}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 8,
    marginTop: 6,
    marginBottom: 12,
    maxWidth: '94%',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    maxWidth: '100%',
  },
  icon: {
    marginRight: 8,
  },
  text: {
    flexShrink: 1,
  },
});
