# Icons Migration: Ionicons -> Phosphor (`phosphor-react-native`) — COMPLETED

**Status:** Implemented, independently reviewed (verdict: APPROVE), typecheck + iOS Metro export passing.
**Installed version:** `phosphor-react-native` `^3.0.6` (see `package.json`).

## Decision & Rationale
- **Library:** `phosphor-react-native` (MIT-licensed, tree-shakeable SVG icons).
- **Compatibility:** `react-native-svg` (`15.15.3`) was already installed, so no native rebuild or `metro.config.js` SVG transformer was required. Metro resolves and transpiles the package's TS source without extra config (confirmed via `npx expo export --platform ios`).
- **Why Phosphor:** Warm, slightly rounded geometry fits NurtureAI's pastel/oat-milk palette (`src/theme/theme.ts`) and `Inter` typography. `regular` and `fill` weights support active/inactive tabs and health-tracking cards.
- **`@expo/vector-icons` intentionally kept in `package.json`:** `expo` depends on it. It is no longer imported anywhere in `app/` or `src/`.

## Naming Convention
- All imports use the canonical v3 `*Icon` exports (e.g. `HouseIcon`, `XIcon`), NOT the deprecated unprefixed aliases (`House`, `X`).
- Dynamic icon data stores component references (`icon: DropIcon`) typed as Phosphor's `Icon` (`import { type Icon } from 'phosphor-react-native'`), replacing the old `keyof typeof Ionicons.glyphMap` types.

## Weight & Styling Strategy (as implemented)
**No `duotone` weights are used anywhere.** The original plan proposed duotone for tracking/feature cards; this was dropped in favor of a simpler, more consistent scheme:
- **Tab Bar (`app/(tabs)/_layout.tsx`):** `weight={focused ? 'fill' : 'regular'}` on all four tabs (`HouseIcon`, `ChatCircleDotsIcon`, `ChartLineUpIcon`, `UserIcon`).
- **Solid/filled Ionicons glyphs** (e.g. `sparkles`, `camera`, `images`, `heart`, `star`, `checkmark-circle`, `close-circle`, `flag`): `weight="fill"`.
- **Ionicons `*-outline` glyphs:** `weight="regular"` (the default; prop omitted).
- **Stroke-style glyphs** (`close` -> `XIcon`, `add` -> `PlusIcon`, `checkmark` -> `CheckIcon`, `chevron-*` -> `CaretLeftIcon`/`CaretRightIcon`, `arrow-up` -> `ArrowUpIcon`, `time`/`time-outline` -> `ClockIcon`): `weight="bold"` to approximate Ionicons stroke thickness.
- `size`, `color`, and `style` props were preserved 1:1 in every replacement.
- **Tree-shaking:** direct named imports from `phosphor-react-native` only; no dynamic whole-set imports.

## Scope Completed (25 files, 124 icon usages)
- **Navigation & Shared UI:** `app/(tabs)/_layout.tsx`, `src/components/ui/CalendarPicker.tsx`, `app/(tabs)/profile.tsx`, `app/(modals)/settings.tsx`, `app/(modals)/pregnancy-card.tsx`, `app/(modals)/paywall.tsx`, `src/features/auth/screens/LoginScreen.tsx`, `src/features/auth/screens/RegisterScreen.tsx`.
- **Home & Tracking:** `src/features/home/screens/HomeScreen.tsx`, `src/features/tracking/components/{MealScanner,VitaminChecklist,WaterTracker,WeeklyAveragesWidget,WeightLogger,TrackingSummaryHeader,SymptomLogger,KickCounter}.tsx`, `src/features/calendar/screens/PregnancyCalendarScreen.tsx`.
- **Chat:** `src/features/chat/screens/ChatScreen.tsx`, `src/features/chat/components/{UserMemoryModal,AIProviderSelector,ChatInputBar,ChatBubble,MessageLimitBanner,MarkdownMessage}.tsx`.

## Ionicons -> Phosphor Mapping Reference (as implemented)
- **Navigation / Chrome:** `home`/`home-outline` -> `HouseIcon`; `chatbubble-ellipses(-outline)` -> `ChatCircleDotsIcon`; `chatbubbles-outline` -> `ChatsCircleIcon`; `analytics(-outline)` -> `ChartLineUpIcon`; `person(-outline)` -> `UserIcon`; `close` -> `XIcon` (bold); `close-circle` -> `XCircleIcon` (fill); `chevron-forward` -> `CaretRightIcon` (bold); `chevron-back` -> `CaretLeftIcon` (bold); `arrow-up` -> `ArrowUpIcon` (bold); `add` -> `PlusIcon` (bold); `settings` -> `GearIcon`; `pencil` -> `PencilSimpleIcon`; `create-outline` -> `NotePencilIcon`; `trash-outline` -> `TrashIcon`; `checkmark` -> `CheckIcon` (bold); `checkmark-circle` -> `CheckCircleIcon` (fill); `radio-button-off` -> `CircleIcon`; `diamond-outline` -> `DiamondIcon`; `id-card` -> `IdentificationCardIcon`.
- **Health / Pregnancy:** `water` -> `DropIcon`; `medkit` -> `PillIcon` (vitamin context); `medical` -> `FirstAidIcon`; `restaurant` -> `ForkKnifeIcon`; `nutrition-outline` -> `BowlFoodIcon`; `pulse` -> `HeartbeatIcon` (regular); `scale` -> `ScalesIcon`; `heart` -> `HeartIcon`; `leaf-outline` -> `LeafIcon`; `sparkles` -> `SparkleIcon` (fill); `calendar`/`calendar-outline` -> `CalendarIcon`; `camera` -> `CameraIcon` (fill); `images` -> `ImagesIcon` (fill); `stats-chart` -> `ChartBarIcon`; `time`/`time-outline` -> `ClockIcon` (bold); `flag(-outline)` -> `FlagIcon`; `bookmark-outline` -> `BookmarkSimpleIcon`; `gift-outline` -> `GiftIcon`; `hand-left(-outline)` -> `HandIcon` (kick counter); `flash` -> `LightningIcon`; `warning` -> `WarningCircleIcon`; `construct`/`wrench` -> `WrenchIcon`.
- **Auth / Trust:** `mail-outline` -> `EnvelopeIcon`; `lock-closed`/`lock-closed-outline` -> `LockIcon`; `shield-checkmark` -> `ShieldCheckIcon`; `information-circle-outline` -> `InfoIcon`; `star` -> `StarIcon`; `logo-electron` -> `AtomIcon` (OpenAI provider glyph).

### Contextual mapping decisions (reviewed and approved)
The same source glyph was deliberately mapped to different targets where the source app reused one glyph for unrelated features — migration preserves *meaning*, not glyph identity:
- **`fitness` (Ionicons barbell):** -> `BarbellIcon` in weight/body contexts (`HomeScreen` "Weight & Body" action, `TrackingSummaryHeader` weight metric, `WeeklyAveragesWidget` "Weight Today"), but -> `HeartbeatIcon` in `app/(modals)/paywall.tsx` for the "Clinical Kick & Contraction Logs" feature row (fetal-movement monitoring — a barbell would be semantically wrong). Consistent with `SymptomLogger`'s clinical-vitals `HeartbeatIcon`.
- **`medkit`:** -> `PillIcon` (not `FirstAidKitIcon`) because both usages are vitamin tracking.
- **`nutrition-outline`:** -> `BowlFoodIcon` for the empty meal-history state.

## Verification (all passing)
- `npm run typecheck` (`tsc --noEmit`): zero errors.
- `npx tsc --noEmit --noUnusedLocals`: no unused icon imports.
- Zero `Ionicons` / `@expo/vector-icons` / `glyphMap` references remain in `app/` or `src/`.
- `npx expo export --platform ios`: full Metro bundle succeeded.
- Independent adversarial review (two rounds): final verdict APPROVE with no findings.
- Remaining unverified area: visual/device inspection of tabs, cards, and modals on iOS/Android has not been performed (no automated UI tests configured in this repo).
