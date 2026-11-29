import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '@shopify/restyle';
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
          accessibilityRole="button"
          accessibilityLabel={question}
          style={[
            styles.chip,
            { backgroundColor: theme.colors.warmSurfaceSoft, borderColor: theme.colors.border },
          ]}
        >
          <ArrowBendDownRightIcon size={12} color={theme.colors.primary} style={styles.icon} />
          <Text style={[styles.text, { color: theme.colors.primary }]} numberOfLines={2}>
            {question}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 6,
    marginTop: 2,
    marginLeft: 8,
    marginBottom: 6,
    maxWidth: '94%',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
    maxWidth: '100%',
  },
  icon: {
    marginRight: 6,
  },
  text: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    lineHeight: 16,
    flexShrink: 1,
  },
});
