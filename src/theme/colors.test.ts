import { theme } from '@/theme';
import { appSourceFiles, findLineViolations } from '../../test/sourceFiles';
import { FEATURES } from './features';

type ColorToken = keyof typeof theme.colors;

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two theme tokens. */
function contrast(a: ColorToken, b: ColorToken): number {
  const [hi, lo] = [luminance(theme.colors[a]), luminance(theme.colors[b])].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT_PAIRS: [ColorToken, ColorToken][] = [
  ['textInverse', 'primary'],
  ['primary', 'surfaceElevated'],
  ['primary', 'mainBackground'],
  ['primaryDark', 'primaryLight'],
  ['textMuted', 'surfaceElevated'],
  ['textMuted', 'mainBackground'],
  ['textMuted', 'warmSurfaceSoft'],
  ['textInverse', 'error'],
  ['success', 'surfaceElevated'],
  ['success', 'successSoft'],
  ['warning', 'surfaceElevated'],
  ['warning', 'warningSoft'],
  ['premium', 'premiumSoft'],
  ['error', 'surfaceElevated'],
  ['error', 'errorSoft'],
];

describe('colour contrast', () => {
  it.each(TEXT_PAIRS)('%s on %s is readable as text (4.5:1)', (text, background) => {
    expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(Object.entries(FEATURES))('%s works as text on white and as an icon on its tint', (_id, feature) => {
    expect(contrast(feature.color, 'surfaceElevated')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(feature.color, feature.soft)).toBeGreaterThanOrEqual(3);
  });
});

describe('tracker identity', () => {
  it('gives every tracker its own colour, tint and icon', () => {
    const features = Object.values(FEATURES);
    for (const values of [
      features.map((f) => theme.colors[f.color]),
      features.map((f) => theme.colors[f.soft]),
      features.map((f) => f.icon),
    ]) {
      expect(new Set<unknown>(values).size).toBe(features.length);
    }
  });
});

describe('status colours', () => {
  it('never reuses a tracker colour, so a warning cannot look like a tracker', () => {
    const trackers = Object.values(FEATURES).map((f) => theme.colors[f.color]);
    for (const status of ['success', 'warning', 'error'] as const) {
      expect(trackers).not.toContain(theme.colors[status]);
    }
  });
});

describe('codebase colour guardrails (see docs/COLORS.md)', () => {
  const files = appSourceFiles();

  it('forbids hand-typed colours outside src/theme', () => {
    expect(
      findLineViolations(files, (line) =>
        /(?<!&)#(?:[0-9A-Fa-f]{8}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{3,4})\b|\b(?:rgb|hsl)a?\(/.test(line)
      )
    ).toEqual([]);
  });

  it('forbids named colours in colour props outside src/theme', () => {
    expect(
      findLineViolations(files, (line) =>
        /(?:[cC]olor|fill|stroke)\s*[:=]\s*\{?\s*['"](?:red|green|blue|orange|yellow|purple|pink|gr[ae]y|brown|cyan|magenta|teal)['"]/.test(line)
      )
    ).toEqual([]);
  });

  it('keeps tracker tokens behind FEATURES', () => {
    expect(findLineViolations(files, (line) => /\bfeature(?:Water|Vitamins|Nutrition|Weight|Kicks|Symptoms|Glucose|Bp)(?:Soft)?\b/.test(line))).toEqual([]);
  });
});
