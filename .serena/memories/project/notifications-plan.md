# Notifications, Habit Trends & AI Proposals — Plan (2026-12-01)

**Status:** Implemented 2026-12-04. Automated checks green; native build, remote migration/deploy and device verification pending — see `mem:project/notifications-test-status`.

## Locked Product Decisions (2026-12-01)
1. **Delivery (V1):** Local notifications only (`expo-notifications` scheduled, suppressed, and cancelled on-device). Hybrid remote Expo Push (Edge Function + `pg_cron`) is recorded in `mem:project/future-plans`.
2. **Categories (V1):** Pills/vitamins (`medication`) and water (`hydration`). Diet/meal reminder schedules and manual quick-meal logging are skipped for V1 and recorded in `mem:project/future-plans` (existing `meal_logs` may still inform non-reminder AI habit tips inside the weekly Pro digest or Chat).
3. **AI Cadence & Tiering:** Weekly & **Nurture+ Pro only** (`isPremium` checked server-side + client-side, 7-day cooldown). Deterministic code-side trend metrics, rule-based checks, and reminder scheduling run locally with zero LLM cost for all users.
4. **Hydration & Nutrition Targets:** Unify default daily water goal to **2000 ml** across `HomeScreen`, `TrackingSummaryHeader`, `WaterTracker`, `trackingStore`, and `hydration_logs.daily_target_ml`, and make daily water and calorie goals user-editable.
5. **UI Surface:** Dedicated **Reminders & Smart Insights** modal (`app/(modals)/reminders.tsx`, registered in `app/(modals)/_layout.tsx`) reachable from `HomeScreen`, `TrackScreen`, `Profile`, and `Settings`.

---

## Core Principle: Code-Side First
All deterministic computation stays in tested TypeScript/SQL code:
- **Code-side:** 14–30 day habit aggregation, local-day grouping, time-of-day dip detection, median pill-log time & drift calculation, rule-based baseline suggestions, quiet hours filtering, same-day smart suppression when logs happen, and local notification scheduling/cancellation.
- **AI-side (weekly, Pro-only):** Receives only the compact, fenced `HabitTrendSummary` JSON (~300–500 tokens) + `active_reminders` + `pregnancy_week` + `user_memory` notes (never raw log arrays or PII) to produce personalized weekly encouragement, habit tips, and up to 3 actionable reminder proposals (`status: 'pending'`) requiring explicit user confirmation.

---

## Implementation Plan

### 1. Database & Types (Supabase Migration)
- **Extend `public.reminders`:**
  - Add columns: `body TEXT`, `schedule_kind TEXT NOT NULL DEFAULT 'daily'` (`'daily' | 'interval' | 'weekdays' | 'one_time'`), `time_of_day TEXT` (`HH:mm`), `days_of_week SMALLINT[]`, `interval_minutes INTEGER`, `target_key TEXT`, `source TEXT NOT NULL DEFAULT 'manual'` (`'manual' | 'ai_proposed'`), `quiet_start TEXT`, `quiet_end TEXT`, `timezone TEXT`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
- **Add `public.notification_preferences` (RLS: `auth.uid() = user_id`):**
  - `user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`
  - `notifications_enabled BOOLEAN NOT NULL DEFAULT false`
  - `pills_enabled BOOLEAN NOT NULL DEFAULT true`
  - `hydration_enabled BOOLEAN NOT NULL DEFAULT true`
  - `quiet_hours_start TEXT NOT NULL DEFAULT '22:00'`
  - `quiet_hours_end TEXT NOT NULL DEFAULT '08:00'`
  - `daily_water_goal_ml INTEGER NOT NULL DEFAULT 2000 CHECK (daily_water_goal_ml BETWEEN 500 AND 6000)`
  - `daily_calorie_goal INTEGER NOT NULL DEFAULT 2200 CHECK (daily_calorie_goal BETWEEN 1000 AND 5000)`
  - `timezone TEXT`
  - `last_ai_review_at TIMESTAMPTZ`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Add `public.habit_proposals` (RLS: `auth.uid() = user_id`):**
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`
  - `category TEXT NOT NULL CHECK (category IN ('hydration', 'medication', 'diet'))`
  - `proposal_type TEXT NOT NULL CHECK (proposal_type IN ('create_reminder', 'adjust_time', 'habit_tip'))`
  - `title TEXT NOT NULL`
  - `summary TEXT NOT NULL`
  - `suggested_payload JSONB` (e.g. `{ reminder_type, title, time_of_day, interval_minutes, days_of_week, target_key }`)
  - `trend_snapshot JSONB`
  - `source TEXT NOT NULL CHECK (source IN ('code_rule', 'ai'))`
  - `status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'dismissed'))`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
  - `resolved_at TIMESTAMPTZ`
- **Update `hydration_logs.daily_target_ml` default** to `2000`.
- **Types & DB Tests:** Update `src/types/database.ts`, `src/types/common.ts`, and add pgTAP coverage in `supabase/tests/`.

### 2. Code-Side Habit Trend Engine (`src/features/notifications/services/habitTrendAnalyzer.ts`)
Pure functions operating on 14–30 days of `hydration_logs` and `vitamin_logs` (plus `meal_logs` / `symptom_logs` read-only context):
- **Hydration metrics:** local-day totals (`yyyy-MM-dd`), avg ml/day, goal-hit rate (`daysMetGoal / trackedDays`), streak, 7-day vs prior 7-day trend (`improving | stable | declining`), time-of-day distribution (morning `<12:00`, afternoon `12:00–17:00`, evening `>=17:00`), weakest window, weekday vs weekend delta.
- **Pill/vitamin metrics:** per-vitamin adherence rate over 14 days, missed days, median actual log time (`HH:mm`), time drift vs active reminder `time_of_day`, weekday vs weekend variance.
- **Diet summary (read-only insight context):** avg meals/day, avg calories & protein/carbs/fat over tracked days, pregnancy-safety flags count (no diet reminder schedules created).
- **Deterministic rule-based proposals (`generateRuleBasedProposals`):**
  - Shift pill reminder when median actual log time drifts >= 45 min from scheduled time.
  - Suggest hydration nudge before user's afternoon/evening drop-off window when goal-hit rate < 60%.
  - Flag `needsWeeklyAiReview` when 7 days have elapsed since `last_ai_review_at` (and user is Pro).

### 3. Local Notification Scheduler & Smart Suppression (`src/config/notifications.ts`, `src/features/notifications/`)
- Wire `expo-notifications` permission flow + Android channels (`pills`, `hydration`, `insights`).
- **Quiet-hours enforcement:** filter/clamp generated trigger times outside `[quiet_hours_start, quiet_hours_end]`.
- **Smart suppression on log & foreground sync (`notificationScheduler.ts`):**
  - Logging a vitamin in `VitaminChecklist` or `HomeScreen` cancels remaining *same-day* pending/follow-up reminders for that `target_key` while keeping tomorrow's recurring slot.
  - Logging water recalculates `todayWater >= daily_water_goal_ml`: if met, cancel remaining same-day hydration nudges; otherwise push back the next interval nudge by the configured cooldown.
- **Notification tap & quick actions:**
  - Wire `addNotificationResponseReceivedListener` in `src/core/providers.tsx` to route taps to `/(tabs)/track` or `/(modals)/reminders`, and handle quick actions (`+250 ml water`, `Mark Prenatal taken`).
- **Sign-out / account deletion cleanup:** `authService.clearLocalData()` cancels all scheduled local notifications (`cancelAllScheduledNotificationsAsync`).
- **Unify water target to 2000 ml:** Update `HomeScreen.tsx`, `TrackingSummaryHeader.tsx`, `WaterTracker.tsx`, `trackingStore.ts`, and `trackingService.ts` to read the user's configured `daily_water_goal_ml` (default `2000`).

### 4. Weekly Pro AI Habit Advisor & Chat Integration
- **Edge Function `supabase/functions/habit-advisor/index.ts`:**
  - Auth via `getCaller(req)`, rate limited via `checkRateLimit(supabase, 'habit-advisor', 3)`, **Pro-only** (`await isPremium(user.id)` — returns `402` if not Pro), enforces 7-day cooldown via `notification_preferences.last_ai_review_at` (unless forced within policy or expired).
  - Receives `HabitTrendSummary`, `active_reminders`, `pregnancy_week`, and reads `user_memory` server-side; wraps untrusted text with `fenceData`.
  - Uses Gemini structured JSON output to return `{ summary, proposals[] }` (max 3 proposals covering pill/water schedules and optional diet/hydration habit tips) and inserts `pending` rows into `habit_proposals`.
- **`chat-orchestrator` enhancement:**
  - Add `get_habit_trends` tool (fetches/computes compact 14-day hydration/vitamin/meal trend summary server-side) and `propose_reminder` tool (creates a `pending` `habit_proposals` row for pill/water reminders when Pro user asks in chat, never mutating `reminders` without user tap).

### 5. UI, Legal/Compliance Sync & Verification
- **Dedicated Modal `app/(modals)/reminders.tsx`:**
  - Register in `app/(modals)/_layout.tsx`.
  - Sections: Permission banner, Notification Preferences (master toggle, Quiet Hours, editable Daily Water & Calorie goals), Pill Reminders (per-vitamin time/days), Hydration Nudges (interval + active window), and **Smart Insights & Weekly Proposals** (code-side 14-day trend summary cards for everyone + Weekly AI Review card gated with Nurture+ Pro upsell for free users; Apply/Dismiss buttons on pending proposals).
  - Entry points: bell/reminder triggers in `HomeScreen`, `TrackScreen`, `Profile`, and `Settings`.
  - Follow repo rules: `function` declarations only, `@shopify/restyle` tokens, `phosphor-react-native` icons only.
- **Legal & Compliance Sync:**
  - Update `src/content/legalDocuments.ts` (Privacy Policy: local notification preferences, reminder schedules, and health trend summaries; Medical & AI Disclaimer: self-managed wellness reminders are not clinical medication alarms) and bump `LEGAL_POLICY_VERSION`.
  - Update `app/(modals)/settings.tsx` (`handleExportData`) to export `reminders`, `notification_preferences`, and `habit_proposals`.
  - Update `supabase/functions/delete-account/index.ts` if needed (all new tables reference `auth.users(id) ON DELETE CASCADE`).
- **Verification:**
  - Jest tests: `habitTrendAnalyzer.test.ts`, `notificationScheduler.test.ts`, `reminderService.test.ts`, `RemindersScreen.test.tsx`, updated `WaterTracker`/`trackingService` tests.
  - Deno tests: `habit-advisor` & `chat-orchestrator` tests (`npm run test:edge`, `npm run check:edge`).
  - pgTAP tests: `npm run test:db`.
  - `npm run typecheck` and `npm test`.
