import React from 'react';
import { useAuthStore } from '@/stores/authStore';
import { Box, Text } from '@/theme/restyleComponents';
import { Touchable } from '@/components/primitives/Touchable';

interface SuggestedQuestionsProps {
  /** Absent when the weekly limit is reached: the greeting stays, the questions go. */
  onSelect?: (question: string) => void;
}

/** `label` is on the button; `question` is what gets sent, so the assistant has something to answer. */
const SUGGESTIONS = [
  { label: 'How to measure blood pressure', question: 'How do I measure my blood pressure correctly at home?' },
  { label: 'My diet', question: 'How does my diet look today?' },
  { label: 'Water log', question: 'How much water have I logged today?' },
];

/** Greeting and first questions of an empty chat. */
export function SuggestedQuestions({ onSelect }: SuggestedQuestionsProps) {
  const firstName = useAuthStore((s) => s.user?.first_name)?.trim();

  return (
    <Box gap="s" alignItems="flex-start">
      <Text variant="h3" color="textPrimary">
        {firstName ? `Hey ${firstName}` : 'Hey'}, how could I help:
      </Text>
      {!!onSelect &&
        SUGGESTIONS.map(({ label, question }) => (
          <Touchable key={label} onPress={() => onSelect(question)} activeScale={0.96}>
            <Box
              minHeight={44}
              justifyContent="center"
              paddingHorizontal="m"
              borderRadius="l"
              backgroundColor="surfaceElevated"
              borderWidth={1}
              borderColor="border"
            >
              <Text variant="bodySmall" weight="medium" color="textPrimary">
                {label}
              </Text>
            </Box>
          </Touchable>
        ))}
    </Box>
  );
}
