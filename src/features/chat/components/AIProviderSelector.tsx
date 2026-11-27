import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { Box, Text } from '@/theme/restyleComponents';
import { type AIProvider } from '@/types/common';
import { AtomIcon, LightningIcon, LockIcon, SparkleIcon } from 'phosphor-react-native';

interface AIProviderSelectorProps {
  selectedProvider: AIProvider;
  selectedModel: string;
  onSelectProvider: (provider: AIProvider, model?: string) => void;
}

const GEMINI_MODEL_ID = process.env.EXPO_PUBLIC_GEMINI_MODEL || 'gemini-3.1-flash-lite';
const GEMINI_DISPLAY_NAME = GEMINI_MODEL_ID
  .split('-')
  .map((word: string) => word.charAt(0).toUpperCase() + word.slice(1))
  .join(' ');

export function AIProviderSelector({
  selectedProvider,
  selectedModel,
  onSelectProvider,
}: AIProviderSelectorProps) {
  const isGemini = selectedProvider === 'gemini';
  const isGroq = selectedProvider === 'groq';
  const isOpenAI = selectedProvider === 'openai';

  // OpenAI is deactivated by user request, but code is preserved intact
  const isOpenAIDeactivated = true;

  return (
    <Box marginTop="xs">
      <Box
        flexDirection="row"
        borderRadius="full"
        alignSelf="flex-start"
        style={styles.container}
      >
      {/* 1. Google Gemini */}
      <TouchableOpacity
        style={[styles.chip, isGemini ? styles.activeChip : styles.inactiveChip]}
        onPress={() => onSelectProvider('gemini', GEMINI_MODEL_ID)}
        activeOpacity={0.8}
      >
        <SparkleIcon
          size={13}
          color={isGemini ? '#FFFFFF' : '#64748B'}
          weight="fill"
          style={{ marginRight: 5 }}
        />
        <Text
          variant="caption"
          style={[styles.chipText, isGemini ? styles.activeText : styles.inactiveText]}
        >
          {GEMINI_DISPLAY_NAME}
        </Text>
      </TouchableOpacity>

      {/* 2. Groq: openai/gpt-oss-120b */}
      <TouchableOpacity
        style={[styles.chip, isGroq ? styles.activeChip : styles.inactiveChip]}
        onPress={() => onSelectProvider('groq', 'openai/gpt-oss-120b')}
        activeOpacity={0.8}
      >
        <LightningIcon
          size={13}
          color={isGroq ? '#FFFFFF' : '#64748B'}
          weight="fill"
          style={{ marginRight: 5 }}
        />
        <Text
          variant="caption"
          style={[styles.chipText, isGroq ? styles.activeText : styles.inactiveText]}
        >
          GPT-OSS 120B
        </Text>
      </TouchableOpacity>

      {/* 3. OpenAI (Preserved in code, deactivated in UI) */}
      <TouchableOpacity
        style={[
          styles.chip,
          isOpenAI ? styles.activeChip : styles.inactiveChip,
          isOpenAIDeactivated && styles.deactivatedChip,
        ]}
        onPress={() => {
          // Deactivated: preserved for future reactivation without deleting code
          if (!isOpenAIDeactivated) {
            onSelectProvider('openai', 'gpt-4o-mini');
          }
        }}
        disabled={isOpenAIDeactivated}
        activeOpacity={0.8}
      >
        {isOpenAIDeactivated ? (
          <LockIcon size={12} color="#94A3B8" style={{ marginRight: 4 }} />
        ) : (
          <AtomIcon size={12} color="#94A3B8" style={{ marginRight: 4 }} />
        )}
        <Text
          variant="caption"
          style={[styles.chipText, styles.deactivatedText]}
        >
          GPT-4o Mini
        </Text>
      </TouchableOpacity>
      </Box>
      <Text variant="caption" color="textMuted" style={{ fontSize: 10, marginTop: 4, marginLeft: 4 }}>
        External AI provider: {isGroq ? 'Groq' : 'Google Gemini'}
      </Text>
    </Box>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    padding: 3,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#EFE7DC',
    shadowColor: '#6B4032',
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
    elevation: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  activeChip: {
    backgroundColor: '#E06D8C',
    shadowColor: '#E06D8C',
    shadowOpacity: 0.25,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 2,
  },
  inactiveChip: {
    backgroundColor: 'transparent',
  },
  deactivatedChip: {
    opacity: 0.4,
    backgroundColor: 'transparent',
  },
  chipText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  activeText: {
    color: '#FFFFFF',
  },
  inactiveText: {
    color: '#5C4E49',
  },
  deactivatedText: {
    color: '#A39690',
  },
});
