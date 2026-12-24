import React from 'react';
import { StyleSheet } from 'react-native';
import { renderWithProviders } from '../../test/testUtils';
import { appSourceFiles, findLineViolations, relativePath } from '../../test/sourceFiles';
import { Text } from './restyleComponents';
import {
  FONT_FAMILIES,
  FONT_FAMILY_NAME,
  ITALIC_FONT_FAMILIES,
  MIN_FONT_SIZE,
  TYPE_SCALE,
  inputTextStyle,
  tabBarLabelStyle,
  textVariants,
} from './typography';

describe('typography tokens', () => {
  it('enforces Inter as the sole font family across all loaded weights and styles', () => {
    expect(FONT_FAMILY_NAME).toBe('Inter');
    for (const family of [
      ...Object.values(FONT_FAMILIES),
      ...Object.values(ITALIC_FONT_FAMILIES),
    ]) {
      expect(family).toMatch(/^Inter_/);
    }
  });

  it('enforces MIN_FONT_SIZE = 11 and integer lineHeight >= fontSize on all scale entries', () => {
    expect(MIN_FONT_SIZE).toBe(11);

    for (const [name, token] of Object.entries({ ...TYPE_SCALE, ...textVariants })) {
      expect({ name, size: token.fontSize }).toEqual({
        name,
        size: expect.any(Number),
      });
      expect(token.fontSize).toBeGreaterThanOrEqual(MIN_FONT_SIZE);
      expect(Number.isInteger(token.lineHeight)).toBe(true);
      expect(token.lineHeight).toBeGreaterThanOrEqual(token.fontSize);
      expect(token.fontFamily).toMatch(/^Inter_/);
      expect('fontWeight' in token).toBe(false);
    }

    expect(inputTextStyle.fontSize).toBeGreaterThanOrEqual(MIN_FONT_SIZE);
    expect(inputTextStyle.lineHeight).toBeUndefined();
    expect(inputTextStyle.fontFamily).toMatch(/^Inter_/);
    expect(inputTextStyle.fontWeight).toBeUndefined();

    expect(tabBarLabelStyle.fontSize).toBeGreaterThanOrEqual(MIN_FONT_SIZE);
    expect(tabBarLabelStyle.lineHeight).toBeGreaterThanOrEqual(tabBarLabelStyle.fontSize as number);
    expect(tabBarLabelStyle.fontFamily).toMatch(/^Inter_/);
    expect(tabBarLabelStyle.fontWeight).toBeUndefined();
  });
});

describe('Text wrapper', () => {
  it('maps weight prop to static Inter fontFamily and applies variant metrics', async () => {
    const screen = await renderWithProviders(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(Text, { variant: 'body', weight: 'bold' }, 'Hello'),
        React.createElement(Text, { variant: 'overline' }, 'Label')
      )
    );

    const boldStyle = StyleSheet.flatten(screen.getByText('Hello').props.style);
    expect(boldStyle.fontFamily).toBe(FONT_FAMILIES.bold);
    expect(boldStyle.fontSize).toBe(TYPE_SCALE.body.fontSize);
    expect(boldStyle.lineHeight).toBe(TYPE_SCALE.body.lineHeight);
    expect(boldStyle.fontWeight).toBeUndefined();

    const overlineStyle = StyleSheet.flatten(screen.getByText('Label').props.style);
    expect(overlineStyle.fontFamily).toBe(FONT_FAMILIES.semibold);
    expect(overlineStyle.fontSize).toBe(MIN_FONT_SIZE);
    expect(overlineStyle.textTransform).toBe('uppercase');
  });
});

describe('codebase typography guardrails', () => {
  const files = appSourceFiles();

  it('forbids fontWeight outside src/theme', () => {
    expect(findLineViolations(files, (line) => /\bfontWeight\b/.test(line))).toEqual([]);
  });

  it('forbids hardcoded fontFamily literals outside src/theme', () => {
    expect(
      findLineViolations(files, (line) => /\bfontFamily\s*[:=]\s*['"{]/.test(line))
    ).toEqual([]);
  });

  it('forbids fontSize below 11px and raw fontSize literals outside src/theme', () => {
    expect(
      findLineViolations(files, (line) => /\bfontSize\s*[:=]\s*\{?\s*\d/.test(line))
    ).toEqual([]);
  });

  it('forbids importing Text directly from react-native outside src/theme', () => {
    // MarkdownMessage uses raw RNText for nested inline markdown spans styled with TYPE_SCALE/FONT_FAMILIES.
    const allowedRelativePaths = new Set(['src/features/chat/components/MarkdownMessage.tsx']);
    const checkedFiles = files.filter(
      (file) => !allowedRelativePaths.has(relativePath(file))
    );
    expect(
      findLineViolations(
        checkedFiles,
        (line) =>
          /from\s+['"]react-native['"]/.test(line) &&
          /\{[^}]*\bText\b[^}]*\}/.test(line)
      )
    ).toEqual([]);
  });
});
