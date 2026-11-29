import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@shopify/restyle';
import { type Icon } from 'phosphor-react-native';
import { type IMessage } from 'react-native-gifted-chat';
import { type Theme } from '@/theme/theme';
import { MarkdownMessage } from './MarkdownMessage';

/** Bubble bounds in window coordinates. */
export interface BubbleRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MessageMenuTarget {
  message: IMessage;
  rect: BubbleRect;
}

export interface MessageMenuAction {
  label: string;
  icon: Icon;
  onPress: () => void;
}

interface MessageActionMenuProps {
  target: MessageMenuTarget | null;
  actions: MessageMenuAction[];
  onClose: () => void;
}

const MENU_WIDTH = 220;
const ROW_HEIGHT = 46;
const GAP = 8;
const GUTTER = 16;

/**
 * Context menu for a held message: the message is lifted above a blurred backdrop and the
 * actions sit right-aligned under it, so the menu never covers the message itself.
 */
export function MessageActionMenu({ target, actions, onClose }: MessageActionMenuProps) {
  const theme = useTheme<Theme>();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  let layout: { top: number; previewLeft: number; previewWidth: number; previewMaxHeight: number } | null = null;
  if (target) {
    const { rect } = target;
    const menuHeight = actions.length * ROW_HEIGHT;
    const topLimit = insets.top + GAP;
    const bottomLimit = height - insets.bottom - GUTTER;
    // Tall messages are clipped so the menu always fits on screen below them.
    const previewMaxHeight = Math.max(ROW_HEIGHT, bottomLimit - topLimit - GAP - menuHeight);
    const previewHeight = Math.min(rect.height, previewMaxHeight);
    const top = Math.max(topLimit, Math.min(rect.y, bottomLimit - menuHeight - GAP - previewHeight));
    layout = { top, previewLeft: rect.x - GUTTER, previewWidth: rect.width, previewMaxHeight };
  }

  const isUser = target?.message.user._id === 'current-user';

  return (
    <Modal visible={target !== null} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close message menu">
        <BlurView intensity={30} tint="light" style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, styles.dim]} />
      </Pressable>

      {target && layout && (
        <View style={[styles.column, { top: layout.top }]} pointerEvents="box-none">
          <Animated.View
            entering={FadeIn.duration(150)}
            style={[
              styles.preview,
              {
                marginLeft: layout.previewLeft,
                width: layout.previewWidth,
                backgroundColor: isUser ? theme.colors.chatBubbleUser : theme.colors.chatBubbleAI,
                borderColor: theme.colors.border,
                borderWidth: isUser ? 0 : 1,
                borderBottomLeftRadius: isUser ? 20 : 6,
                borderBottomRightRadius: isUser ? 6 : 20,
                shadowColor: theme.colors.shadow,
              },
            ]}
          >
            {/* Inner view clips tall messages; the outer one keeps the shadow (iOS drops shadows on clipped views). */}
            <View style={[styles.previewClip, { maxHeight: layout.previewMaxHeight }]}>
              <MarkdownMessage text={target.message.text} isUser={isUser} />
            </View>
          </Animated.View>

          <Animated.View
            entering={ZoomIn.duration(160)}
            accessibilityRole="menu"
            style={[styles.menu, { backgroundColor: theme.colors.surfaceElevated, shadowColor: theme.colors.shadow }]}
          >
            <View style={styles.menuClip}>
              {actions.map(({ label, icon: ActionIcon, onPress }, index) => (
                <Pressable
                  key={label}
                  onPress={onPress}
                  accessibilityRole="menuitem"
                  style={({ pressed }) => [
                    styles.row,
                    index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border },
                    pressed && { backgroundColor: theme.colors.warmSurfaceSoft },
                  ]}
                >
                  <Text style={[styles.label, { color: theme.colors.textPrimary }]}>{label}</Text>
                  <ActionIcon size={19} color={theme.colors.textSecondary} />
                </Pressable>
              ))}
            </View>
          </Animated.View>
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  dim: {
    backgroundColor: 'rgba(38, 31, 28, 0.12)',
  },
  column: {
    position: 'absolute',
    left: GUTTER,
    right: GUTTER,
    gap: GAP,
  },
  preview: {
    borderRadius: 20,
    padding: 4,
    shadowOpacity: 0.12,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 14,
    elevation: 6,
  },
  previewClip: {
    overflow: 'hidden',
    borderRadius: 16,
  },
  menu: {
    alignSelf: 'flex-end',
    width: MENU_WIDTH,
    borderRadius: 14,
    shadowOpacity: 0.18,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 20,
    elevation: 10,
  },
  menuClip: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  row: {
    height: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  label: {
    fontSize: 15,
    fontFamily: 'Inter_500Medium',
  },
});
