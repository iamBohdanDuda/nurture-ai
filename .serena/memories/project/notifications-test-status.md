# Notifications Feature — Test Status (2026-12-04)

**Status:** Implemented in the working tree. All automated checks that can run locally are green. Native build, remote migration/deploy and on-device verification are still required.

## Verified locally
- `npm run typecheck` — clean.
- Notification Jest suites — 63 tests pass (plus the export test in `settings.test.tsx`):
  `npx jest src/features/notifications src/config/notifications.test.ts reminders.test`
  Covers: schedule plan (quiet hours, intervals, weekdays, one-time, defaults, dedupe, disabled toggles, past times), same-day suppression (water goal, hydration snooze, vitamin target), proposal create/adjust/dismiss, permission mapping, tap data, cold-start/live tap routing, sign-out cleanup, Reminders screen validation/save/toggle/delete/apply.
- Full `npm test` — 283 pass, 7 fail. All failures are in `src/features/chat/hooks/useChat.test.ts` (no `QueryClientProvider`); that file and hook are untouched by the notifications work, so this is pre-existing.
- `npm run test:edge` — 26 pass (including `habit-advisor/parsers.test.ts`).
- `npm run check:edge` — clean.
- `npm run test:db` — 291 pgTAP assertions pass on Docker (RLS, foreign keys, constraints, deletion cascade for `notification_preferences` / `habit_proposals`, reminder schedule constraints).
- `npx expo export --platform ios` (and Android) — Metro bundle succeeds, so the notification imports/config compile for both platforms without a native build.
- `npx expo-doctor` — 20/20 checks pass (dependency/plugin config sane).

## Requires a native build / real device
1. iOS/Android permission prompt and Settings toggle round-trip (Android 13 `POST_NOTIFICATIONS`).
2. Android channels `pills` / `hydration` / `insights`: importance, vibration, sound.
3. Notification categories/quick actions `+250 ml water` and `Mark prenatal taken`; confirm they write to Supabase and suppress the same day.
4. Real delivery timing across timezones and DST, overnight quiet hours, app kill/reboot, and Android Doze/battery saver. Local notifications only cover a rolling 7-day horizon, so nudges stop if the app is not opened for a week (documented shortcut).
5. Tap routing to `/(tabs)/track` and `/(modals)/reminders` from foreground, background and cold start.
6. Permission-denied UX on a real OS prompt (permanently denied requires app settings).
7. `expo-notifications` is a new native dependency: needs a fresh dev/release build; Expo Go cannot validate the production plugin config.

## Requires remote deploy / credentials
1. Migration `20261204141608_notifications_habit_trends.sql` is live (tables and policies checked 2026-12-25).
2. `habit-advisor` is deployed (v1, 2026-12-25). A real review has never been run: it needs a test account with Pro to check the Gemini reply, saved suggestions, 402 for free users and the 7-day cooldown.
3. `chat-orchestrator` is deployed (v22), but `get_habit_trends` / `propose_reminder` still need a check with a live model and a Pro account.
4. Remote RLS + data export + delete-account with a signed-in user (export includes `reminders`, `notification_preferences`, `habit_proposals`).
5. Weekly AI Review end-to-end against the deployed function.

## Not covered by tests
- `habit-advisor/index.ts` request/response integration (only `parsers.ts` is unit-tested).
- Native `expo-notifications` plugin config (icon/color) rendering.
- Signed-in remote data export round-trip (the local payload shape is covered in `settings.test.tsx`).
