import type { TextStyle } from 'react-native';

export const FONT_FAMILY_NAME = 'Inter' as const;
export const MIN_FONT_SIZE = 11 as const;

export const FONT_FAMILIES = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export const ITALIC_FONT_FAMILIES = {
  regular: 'Inter_400Regular_Italic',
  semibold: 'Inter_600SemiBold_Italic',
  bold: 'Inter_700Bold_Italic',
} as const;

export type FontWeight = keyof typeof FONT_FAMILIES;

export const TYPE_SCALE = {
  display: {
    fontFamily: FONT_FAMILIES.bold,
    fontSize: 36,
    lineHeight: 44,
    letterSpacing: -0.8,
  },
  h1: {
    fontFamily: FONT_FAMILIES.bold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.6,
  },
  statValue: {
    fontFamily: FONT_FAMILIES.bold,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.5,
  },
  h2: {
    fontFamily: FONT_FAMILIES.semibold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.4,
  },
  h3: {
    fontFamily: FONT_FAMILIES.semibold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.2,
  },
  body: {
    fontFamily: FONT_FAMILIES.regular,
    fontSize: 16,
    lineHeight: 24,
    letterSpacing: -0.1,
  },
  bodyCompact: {
    fontFamily: FONT_FAMILIES.regular,
    fontSize: 15,
    lineHeight: 22,
    letterSpacing: -0.05,
  },
  bodySmall: {
    fontFamily: FONT_FAMILIES.regular,
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0,
  },
  label: {
    fontFamily: FONT_FAMILIES.semibold,
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0,
  },
  button: {
    fontFamily: FONT_FAMILIES.semibold,
    fontSize: 16,
    lineHeight: 20,
    letterSpacing: -0.1,
  },
  buttonSmall: {
    fontFamily: FONT_FAMILIES.semibold,
    fontSize: 14,
    lineHeight: 18,
    letterSpacing: 0,
  },
  caption: {
    fontFamily: FONT_FAMILIES.medium,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.1,
  },
  micro: {
    fontFamily: FONT_FAMILIES.medium,
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 0.1,
  },
  overline: {
    fontFamily: FONT_FAMILIES.semibold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.8,
  },
} as const satisfies Record<string, TextStyle>;

export type TypeScaleVariant = keyof typeof TYPE_SCALE;

export const textVariants = {
  defaults: {
    ...TYPE_SCALE.body,
    color: 'textPrimary',
  },
  display: {
    ...TYPE_SCALE.display,
    color: 'textPrimary',
  },
  h1: {
    ...TYPE_SCALE.h1,
    color: 'textPrimary',
  },
  statValue: {
    ...TYPE_SCALE.statValue,
    color: 'textPrimary',
  },
  h2: {
    ...TYPE_SCALE.h2,
    color: 'textPrimary',
  },
  h3: {
    ...TYPE_SCALE.h3,
    color: 'textPrimary',
  },
  body: {
    ...TYPE_SCALE.body,
    color: 'textPrimary',
  },
  bodyCompact: {
    ...TYPE_SCALE.bodyCompact,
    color: 'textPrimary',
  },
  bodySmall: {
    ...TYPE_SCALE.bodySmall,
    color: 'textSecondary',
  },
  label: {
    ...TYPE_SCALE.label,
    color: 'textPrimary',
  },
  button: {
    ...TYPE_SCALE.button,
    color: 'textInverse',
  },
  buttonSmall: {
    ...TYPE_SCALE.buttonSmall,
    color: 'textInverse',
  },
  caption: {
    ...TYPE_SCALE.caption,
    color: 'textMuted',
  },
  micro: {
    ...TYPE_SCALE.micro,
    color: 'textMuted',
  },
  overline: {
    ...TYPE_SCALE.overline,
    color: 'textMuted',
    textTransform: 'uppercase' as const,
  },
} as const;

// No lineHeight: iOS TextInput skips the baseline offset that centers Text inside an explicit line box,
// so the value drifts below the unit label. Natural line height keeps inputs vertically centered.
export const inputTextStyle: TextStyle = {
  fontFamily: FONT_FAMILIES.regular,
  fontSize: TYPE_SCALE.body.fontSize,
  letterSpacing: TYPE_SCALE.body.letterSpacing,
};

export const tabBarLabelStyle: TextStyle = {
  fontFamily: FONT_FAMILIES.semibold,
  fontSize: TYPE_SCALE.micro.fontSize,
  lineHeight: TYPE_SCALE.micro.lineHeight,
  letterSpacing: TYPE_SCALE.micro.letterSpacing,
};
