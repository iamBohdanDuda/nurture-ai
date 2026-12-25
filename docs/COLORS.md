# Colour System

Sources of truth: [`src/theme/theme.ts`](../src/theme/theme.ts) (tokens) and [`src/theme/features.ts`](../src/theme/features.ts) (which tracker owns which colour).

## Pick a colour by its job

| Job | Use | Never |
|---|---|---|
| **Action, selection, AI** (every button, link, switch, and icons that are not a tracker) | `primary`, `primaryDark` (text on a tint), `primaryLight` (tint) | A tracker colour on a button |
| **Tracker identity** (icon, progress, chart line, selected chip inside that tracker) | `<FeatureIcon feature="water" />` or `FEATURES.water.color` / `.soft` | A `feature*` token directly |
| **Status** | `success` good, `warning` needs attention, `error` urgent or delete, each with a `Soft` tint | Status colours as decoration |
| **Paid plan** | `premium`, `premiumSoft` | |
| **Text** | `textPrimary`, `textSecondary`, `textMuted`, `textInverse` (on `primary`, `error`, or a tracker colour) | `textMuted` on a coloured tint |

The quick-log marks inside a tracker (the water `+`, the vitamin tick) are part of its progress display, so they keep the tracker colour.

`GRADIENTS.companion` (rose to coral) belongs to the AI companion alone: its avatar, the send button and its memory. Put icons on it, not text.

Two scales live next to the tokens: `SEVERITY_COLORS` (symptom severity 1–5) and `STAGE_COLORS` (calendar periods).

## Trackers

| `FeatureId` | Colour | Tint | Icon |
|---|---|---|---|
| `water` | blue `#2C7993` | `#D6EEF5` | Drop |
| `vitamins` | green `#457B57` | `#E1EEE5` | Pill |
| `nutrition` | coral `#B25430` | `#FDDCD1` | ForkKnife |
| `weight` | lavender `#7F5CC4` | `#F0EBF9` | Person |
| `kicks` | rose `#C04568` (same as `primary`) | `#FCE8ED` | Footprints |
| `symptoms` | plum `#A04E93` | `#F7E6F4` | Thermometer |
| `glucose` | amber `#96690F` | `#FEF3D1` | TestTube |
| `bp` | indigo `#4A67B8` | `#E3E9F8` | Heartbeat |

```tsx
<FeatureIcon feature="glucose" />
<Box backgroundColor={FEATURES.glucose.soft} />
<Path stroke={theme.colors[FEATURES.glucose.color]} />
```

**Adding a tracker:** add its two tokens to `theme.ts`, one entry to `FEATURES`, and a row here. The tests check contrast and that no colour, tint or icon is already taken.

## What enforces this

- **TypeScript:** colour props only accept theme tokens, and the old generic ones (`accent`, `coral`, `secondary`, `info`, `mint`, `peach`, `gold`) no longer exist. Do not bring them back: a colour named after a hue has no owner, which is how water, vitamins and nutrition ended up looking different on every screen.
- **`src/theme/colors.test.ts`** fails on a hand-typed colour outside `src/theme/`, on a direct `feature*` token, on two trackers sharing a colour, and on text below 4.5:1 contrast (3:1 for icons on their tint).

There is no dark theme.
