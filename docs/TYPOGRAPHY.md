# Typography System

Single source of truth: [`src/theme/typography.ts`](../src/theme/typography.ts).

## Rules

1. **One font family: Inter only.** All text uses static Inter font files from `@expo-google-fonts/inter`, loaded in [`app/_layout.tsx`](../app/_layout.tsx). Never use system fonts, monospace fallbacks, or strings like `'Platform'`.
2. **Minimum font size: `11px`** (`MIN_FONT_SIZE = 11`). Never render text smaller than `11px`.
3. **Never use `fontWeight` with static Inter files.** Mixing `fontWeight` with a static `Inter_*` `fontFamily` triggers faux-bold synthesis or system-font fallback on iOS/Android. Always pick weight via the `weight` prop on `<Text>` or `FONT_FAMILIES.*`.
4. **Never pass raw `fontFamily`, `fontSize`, `lineHeight`, or `letterSpacing` on `<Text>`.** Use `variant` and optional `weight`. Raw `fontFamily` and `fontWeight` are omitted from `TextProps` in TypeScript.
5. **Respect Dynamic Type.** Do not set `allowFontScaling={false}`.
6. **True Inter italics only.** Loaded italic faces (`ITALIC_FONT_FAMILIES`) are `Inter_400Regular_Italic`, `Inter_600SemiBold_Italic`, and `Inter_700Bold_Italic`. Do not apply `fontStyle: 'italic'` on upright `Inter_*` families.

## Inter Scale (`TYPE_SCALE` / `textVariants`)

Inter has a tall x-height, so display and heading steps use subtle negative tracking while small and uppercase steps open slightly. Line heights are whole integers.

| Variant | Size | Line Height | Letter Spacing | Default Weight | Usage |
|---|---:|---:|---:|---|---|
| `display` | `36` | `44` | `-0.8` | `bold` | Hero numerals & splash metrics |
| `h1` | `28` | `34` | `-0.6` | `bold` | Screen & paywall hero titles |
| `statValue` | `26` | `32` | `-0.5` | `bold` | KPI / dashboard metric values |
| `h2` | `22` | `28` | `-0.4` | `semibold` | Section & major card headings |
| `h3` | `18` | `24` | `-0.2` | `semibold` | Subsections, modals, card titles |
| `body` *(default)* | `16` | `24` | `-0.1` | `regular` | Default reading copy & inputs |
| `bodyCompact` | `15` | `22` | `-0.05` | `regular` | AI chat prose, menu rows, compact inputs |
| `bodySmall` | `14` | `20` | `0` | `regular` | Secondary copy, metadata, hints |
| `label` | `14` | `20` | `0` | `semibold` | Form labels, row headings, inline links |
| `button` | `16` | `20` | `-0.1` | `semibold` | Standard buttons (`md`/`lg`) |
| `buttonSmall` | `14` | `18` | `0` | `semibold` | Compact buttons & pill CTAs |
| `caption` | `12` | `16` | `0.1` | `medium` | Chips, helper text, table cells, calendar days |
| `micro` | `11` | `15` | `0.1` | `medium` | Minimum-size badges, disclaimers, footers, tab bar |
| `overline` | `11` | `14` | `0.8` | `semibold` | Uppercase section & metric labels (`textTransform: 'uppercase'`) |

## Weights (`FONT_FAMILIES`)

| `weight` | `fontFamily` |
|---|---|
| `regular` | `Inter_400Regular` |
| `medium` | `Inter_500Medium` |
| `semibold` | `Inter_600SemiBold` |
| `bold` | `Inter_700Bold` |

## Usage Patterns

### Standard UI (`@/theme/restyleComponents`)

```tsx
import { Text } from '@/theme/restyleComponents';

<Text variant="h2" color="textPrimary">Weekly Summary</Text>
<Text variant="body" weight="semibold">Emphasized body</Text>
<Text variant="overline">Current Week</Text>
<Text variant="micro" weight="bold" color="primaryDark">NEW</Text>
```

### `TextInput`

```tsx
import { inputTextStyle, TYPE_SCALE, FONT_FAMILIES } from '@/theme';

<TextInput style={[inputTextStyle, { color: theme.colors.textPrimary }]} />
// `inputTextStyle` intentionally omits `lineHeight`: iOS TextInput does not center glyphs in an explicit line box,
// so the typed value would sit below adjacent unit labels. Center inputs by centering their container instead.
// Compact input:
<TextInput style={[TYPE_SCALE.bodyCompact, { fontFamily: FONT_FAMILIES.medium, color: theme.colors.textPrimary }]} />
```

### Navigation Tab Bar

```tsx
import { tabBarLabelStyle } from '@/theme';

tabBarLabelStyle: { ...tabBarLabelStyle, marginTop: 2 }
```

### Inline Markdown / `StyleSheet`

Import `TYPE_SCALE`, `FONT_FAMILIES`, and `ITALIC_FONT_FAMILIES` from `@/theme` (or `@/theme/typography`). Never write raw `fontSize`, `lineHeight`, `fontFamily`, or `fontWeight` literals.

## Automated Enforcement

[`src/theme/typography.test.ts`](../src/theme/typography.test.ts) runs with `npm test` and fails if:
- Any token is below `11px`, missing an integer `lineHeight >= fontSize`, uses a non-Inter font, or sets `fontWeight`.
- Any file under `app/` or `src/` (outside `src/theme/` and `*.test.*`) contains `fontWeight`, raw `fontFamily` string literals, `fontSize < 11`, or imports `Text` directly from `react-native`.
