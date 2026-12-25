import { createTheme } from '@shopify/restyle';
import { textVariants } from './typography';

// Private on purpose: screens pick a role from `theme.colors` or a tracker from `FEATURES`,
// never a raw shade. See docs/COLORS.md.
const palette = {
  rose50: '#FFF7F8',
  rose100: '#FCE8ED',
  rose200: '#F9D0DC',
  rose300: '#F5B5C9',
  rose500: '#C04568',
  rose600: '#A3385A',

  peach50: '#FFF9F5',

  sage100: '#E1EEE5',
  sage500: '#457B57',
  sage600: '#3F7350',
  blue100: '#D6EEF5',
  blue500: '#2C7993',
  coral100: '#FDDCD1',
  coral400: '#D0604A',
  coral500: '#B25430',
  lavender100: '#F0EBF9',
  lavender500: '#7F5CC4',
  plum100: '#F7E6F4',
  plum500: '#A04E93',
  amber100: '#FEF3D1',
  amber300: '#DFA036',
  amber500: '#96690F',
  amber600: '#8A5F0B',
  indigo100: '#E3E9F8',
  indigo500: '#4A67B8',
  red100: '#FBE4E4',
  red500: '#B83838',

  // Warm neutrals: oat milk, linen, stone, espresso
  white: '#FFFFFF',
  canvas: '#FAF7F2',
  linen: '#F6F1EA',
  stone200: '#EFE7DC',
  stone300: '#EAE2D5',
  clay500: '#756963',
  espresso700: '#5C4E49',
  espresso900: '#261F1C',
  black: '#1A1412',
};

/** Type for expo-linear-gradient colors prop */
export type GradientColors = readonly [string, string, ...string[]];

/** Gradient presets used across the app (expo-linear-gradient `colors` prop) */
export const GRADIENTS = {
  primary: [palette.rose500, palette.rose600],
  headerSubtle: [palette.rose50, palette.peach50],
  /** The AI companion: its avatar, the send button, its memory. Icons only, too light for text. */
  companion: [palette.rose500, palette.coral400],
  /** Behind the chat header; ends in `mainBackground`. */
  chatHeader: [palette.rose200, palette.canvas],
} as const satisfies Record<string, GradientColors>;

/** Symptom severity 1-5, calm to alarming. */
export const SEVERITY_COLORS = [palette.sage600, '#8C9A3C', palette.amber300, '#D9703A', palette.red500] as const;

/** Calendar periods: one rose ramp that deepens towards birth, so no period looks like a tracker. */
export const STAGE_COLORS = {
  1: { bg: palette.rose100, border: palette.rose200 },
  2: { bg: palette.rose200, border: palette.rose300 },
  3: { bg: palette.rose300, border: palette.rose500 },
  waiting: { bg: palette.linen, border: palette.clay500 },
  due: { bg: palette.amber100, border: palette.amber300 },
} as const;

const theme = createTheme({
  colors: {
    // Surface
    primaryBackground: palette.white,
    cardBackground: palette.white,
    mainBackground: palette.canvas,
    warmSurfaceSoft: palette.linen,
    surfaceElevated: palette.white,
    surfaceFrosted: 'rgba(255, 255, 255, 0.88)',

    // Brand: actions, selection and AI
    primary: palette.rose500,
    primaryLight: palette.rose100,
    primaryDark: palette.rose600,

    // On top of `primary`
    onPrimaryOverlay: 'rgba(255, 255, 255, 0.25)',
    onPrimaryMuted: '#FFE6EC',

    // Status: good, needs attention, urgent. Never the identity of a tracker.
    success: palette.sage600,
    successSoft: palette.sage100,
    warning: palette.amber600,
    warningSoft: palette.amber100,
    error: palette.red500,
    errorSoft: palette.red100,

    // Paid plan
    premium: palette.amber600,
    premiumSoft: palette.amber100,

    // Tracker identity. Do not use directly: go through FEATURES in ./features.
    featureWater: palette.blue500,
    featureWaterSoft: palette.blue100,
    featureVitamins: palette.sage500,
    featureVitaminsSoft: palette.sage100,
    featureNutrition: palette.coral500,
    featureNutritionSoft: palette.coral100,
    featureWeight: palette.lavender500,
    featureWeightSoft: palette.lavender100,
    featureKicks: palette.rose500,
    featureKicksSoft: palette.rose100,
    featureSymptoms: palette.plum500,
    featureSymptomsSoft: palette.plum100,
    featureGlucose: palette.amber500,
    featureGlucoseSoft: palette.amber100,
    featureBp: palette.indigo500,
    featureBpSoft: palette.indigo100,

    // Text
    textPrimary: palette.espresso900,
    textSecondary: palette.espresso700,
    textInverse: palette.white,
    textMuted: palette.clay500,

    // Input / Border
    border: palette.stone200,
    borderFocused: palette.rose500,
    inputBackground: palette.linen,
    inputPlaceholder: palette.clay500,
    disabledBackground: palette.stone300,
    switchTrackOff: palette.stone300,

    // Navigation
    tabBarActive: palette.rose500,
    tabBarInactive: palette.clay500,
    tabBarBackground: palette.white,

    // Chat
    chatBubbleUser: palette.rose100,
    chatBubbleAI: palette.white,
    chatBubbleUserText: '#3B1F27',
    chatBubbleAIText: palette.espresso900,

    // Misc
    overlay: 'rgba(38, 31, 28, 0.45)',
    overlaySubtle: 'rgba(38, 31, 28, 0.12)',
    tintSubtle: 'rgba(38, 31, 28, 0.05)',
    shadow: '#6B4032', // Warm amber-toned shadow
    transparent: 'transparent',
    white: palette.white,
    black: palette.black,
  },

  spacing: {
    '0': 0,
    xs: 4,
    s: 8,
    m: 16,
    l: 24,
    xl: 32,
    '2xl': 48,
    '3xl': 64,
  },

  borderRadii: {
    none: 0,
    xs: 6,
    s: 10,
    m: 16,
    l: 20,
    xl: 28,
    '2xl': 36,
    full: 9999,
  },

  textVariants,

  breakpoints: {
    phone: 0,
    tablet: 768,
  },

  cardVariants: {
    defaults: {
      backgroundColor: 'cardBackground',
      borderRadius: 'l',
      padding: 'm',
      borderWidth: 1,
      borderColor: 'border',
      shadowColor: 'shadow',
      shadowOpacity: 0.04,
      shadowOffset: { width: 0, height: 3 },
      shadowRadius: 12,
      elevation: 2,
    },
    elevated: {
      backgroundColor: 'surfaceElevated',
      borderRadius: 'xl',
      padding: 'm',
      borderWidth: 1,
      borderColor: 'border',
      shadowColor: 'shadow',
      shadowOpacity: 0.07,
      shadowOffset: { width: 0, height: 6 },
      shadowRadius: 18,
      elevation: 3,
    },
    outlined: {
      backgroundColor: 'primaryBackground',
      borderRadius: 'l',
      padding: 'm',
      borderWidth: 1,
      borderColor: 'border',
    },
    flat: {
      backgroundColor: 'inputBackground',
      borderRadius: 'l',
      padding: 'm',
    },
    glass: {
      backgroundColor: 'surfaceFrosted',
      borderRadius: 'xl',
      padding: 'm',
      borderWidth: 1,
      borderColor: 'border',
      shadowColor: 'shadow',
      shadowOpacity: 0.05,
      shadowOffset: { width: 0, height: 4 },
      shadowRadius: 14,
      elevation: 2,
    },
  },
});

export type Theme = typeof theme;
export default theme;
