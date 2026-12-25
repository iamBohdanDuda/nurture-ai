import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Box, Text } from '@/theme/restyleComponents';
import { CloseButton } from '@/components/layout/CloseButton';
import appTheme from '@/theme/theme';

/** Clears the home indicator. */
const BOTTOM_SPACE = 40;
const SPACE_ABOVE_KEYBOARD = 12;

interface ChatSheetProps {
  isVisible: boolean;
  onClose: () => void;
  closeLabel: string;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  /** Fills the screen up to the status bar: room to type above the keyboard. */
  isTall?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/** Bottom sheet shared by Previous Chats and AI Memory. */
export function ChatSheet({ isVisible, onClose, closeLabel, title, subtitle, icon, isTall, footer, children }: ChatSheetProps) {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={isVisible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? SPACE_ABOVE_KEYBOARD - BOTTOM_SPACE : 0}
      >
        <Pressable
          style={isTall ? { height: insets.top + 8 } : styles.backdrop}
          onPress={onClose}
          accessible={false}
        />
        <Box
          backgroundColor="surfaceElevated"
          borderTopLeftRadius="xl"
          borderTopRightRadius="xl"
          style={isTall ? styles.tallSheet : styles.sheet}
        >
          <Box
            flexDirection="row"
            alignItems="center"
            gap="s"
            padding="m"
            borderBottomWidth={1}
            borderBottomColor="border"
          >
            {icon}
            <Box flex={1}>
              <Text variant="h3" color="textPrimary" accessibilityRole="header">
                {title}
              </Text>
              {!!subtitle && (
                <Text variant="caption" weight="regular" color="textMuted">
                  {subtitle}
                </Text>
              )}
            </Box>
            <CloseButton onPress={onClose} accessibilityLabel={closeLabel} />
          </Box>
          {children}
          <Box flexDirection="row" gap="s" paddingHorizontal="m" style={{ paddingTop: footer ? 12 : 0, paddingBottom: BOTTOM_SPACE }}>
            {footer}
          </Box>
        </Box>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: appTheme.colors.overlay,
    justifyContent: 'flex-end',
  },
  backdrop: {
    flex: 1,
  },
  sheet: {
    maxHeight: '85%',
  },
  tallSheet: {
    flex: 1,
  },
});
