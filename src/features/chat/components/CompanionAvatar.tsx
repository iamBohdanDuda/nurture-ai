import React from 'react';
import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import appTheme, { GRADIENTS } from '@/theme/theme';

const INK = appTheme.colors.textInverse;

/** The assistant's face. Decorative: the name next to it is what screen readers announce. */
export function CompanionAvatar() {
  return (
    <LinearGradient colors={GRADIENTS.companion} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.circle}>
      <Svg width={40} height={40} viewBox="0 0 40 40" fill="none">
        <Path d="M11.5 9.8 Q14 7.6 17 8.6 M23 8.6 Q26 7.6 28.5 9.8" stroke={INK} strokeWidth={0.9} strokeLinecap="round" />
        <Ellipse cx={14.8} cy={9.9} rx={1} ry={1.5} fill={INK} />
        <Ellipse cx={25.4} cy={9.9} rx={1} ry={1.5} fill={INK} />
        <Path d="M18.2 14.6 Q21 17 23.8 14.3" stroke={INK} strokeWidth={0.9} strokeLinecap="round" />
        <Circle cx={22.5} cy={28} r={7.2} fill={INK} opacity={0.18} />
      </Svg>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  circle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    shadowColor: appTheme.colors.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.35,
    shadowRadius: 5,
    elevation: 3,
  },
});
