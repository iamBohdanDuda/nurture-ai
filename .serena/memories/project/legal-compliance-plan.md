# NurtureAI — Legal, Regulatory & Compliance Plan

Audited against the codebase on 2026-11-27. Covers medical/regulatory positioning, privacy & data protection, AI compliance, consumer/subscription law, app store requirements, and corporate/IP readiness.

> **Disclaimer:** This is a technical and operational legal-readiness plan grounded in the codebase—not formal legal advice. Have qualified healthcare, privacy, and consumer-protection counsel review final copy, DPAs, and filings before public launch.

---

## 1. Critical Blockers Found in the Current Codebase (Fix Before Launch)

1. **Unsubstantiated / Non-Existent Clinical & Medical Claims (`app/(modals)/paywall.tsx`, `app/(modals)/settings.tsx`, `app/(modals)/pregnancy-card.tsx`, `src/features/calendar/screens/PregnancyCalendarScreen.tsx`)**
   - `app/(modals)/paywall.tsx` displays:
     - `"OB-GYN Reviewed"` trust badge (line 400)
     - `"doctor-vetted advice"` (line 40)
     - `"NURTURE+ CLINICAL PASS"` (line 180)
     - `"24/7 empathetic obstetric advice & symptom reassurance"` (line 25)
     - `"Clinical Kick & Contraction Logs"` and `"export charts for your OB-GYN"` (lines 34–35) — neither contraction logging nor chart export exists (see also `mem:project/current-gaps`).
   - `app/(modals)/settings.tsx` line 351: `"Unlock clinical AI and meal scanning"`.
   - `app/(modals)/pregnancy-card.tsx` line 120/253: `"NURTURE HEALTH PASS"` / `"Scan to verify maternal clinical pass"`.
   - `PregnancyCalendarScreen.tsx` line 753: `"Clinical Milestones & Scans"`.
   - **Legal risk:** FTC Act § 5 (deceptive advertising), EU Unfair Commercial Practices Directive, Apple Guideline 2.3 (accurate metadata/UI), and triggers FDA SaMD / EU MDR scrutiny.
   - **Action:** Either remove all clinical/doctor-vetted/OB-GYN-reviewed claims and unbuilt feature promises, OR retain an actual board-certified OB-GYN advisory board with documented review protocols, remove unbuilt features ("contraction logs", "export charts"), and replace "clinical" framing with wellness/informational language.

2. **Non-Functional Terms of Service & Privacy Policy Links (`app/(modals)/paywall.tsx`)**
   - Lines 425–435: `"Terms of Service"` and `"Privacy Policy"` buttons currently call `onPress={handleDismiss}`, closing the modal instead of opening legal documents.
   - Neither `RegisterScreen.tsx`, `LoginScreen.tsx`, `OnboardingScreen.tsx`, `SettingsScreen.tsx`, nor `ProfileScreen.tsx` displays or links to Terms of Service, Privacy Policy, or Medical Disclaimer.
   - **Action:** Host public HTTPS Terms of Service, Privacy Policy, and Medical/AI Disclaimer pages; wire real links (`Linking.openURL` or in-app webview/modal) on Paywall, Register, Login, and Settings screens.

3. **Platform-Inaccurate & Incomplete Auto-Renewal Disclosures (`app/(modals)/paywall.tsx`)**
   - Line 385 states `"Cancel anytime in App Store settings with one tap."` — inaccurate on Android (Google Play) and potentially misleading ("one tap").
   - Preview fallbacks (`$59.99`, `$8.99`, `7 days` free trial) appear if `Purchases.getOfferings()` fails or is unconfigured (`paywall.tsx` lines 52–70).
   - **Action:** Implement platform-specific renewal/cancellation disclosures (Apple App Store vs. Google Play, 24-hour renewal window, exact post-trial pricing, auto-renewal terms per Apple Guideline 3.1.2, Google Play Subscriptions Policy, US ROSCA, CA ARL, EU CRD). Disable purchase CTA with a clear loading/unavailable state when live store offerings are not loaded in production.

4. **Incomplete Server-Side Data Deletion (`supabase/functions/delete-account/index.ts`, `supabase/migrations/20261126000000_rate_limiting.sql`)**
   - `edge_rate_limits` stores `user_id UUID NOT NULL` without `REFERENCES auth.users(id) ON DELETE CASCADE`, and `delete-account/index.ts` only explicitly deletes `chat_history`, `user_memory`, and `users` before calling `admin.auth.admin.deleteUser(userId)`.
   - RevenueCat subscriber records (`Purchases.logIn(user.id)` in `src/hooks/useRevenueCat.ts`) are not deleted or flagged on account deletion.
   - **Action:** Add `ON DELETE CASCADE` (or explicit deletion in `delete-account/index.ts`) for `edge_rate_limits`; document/implement RevenueCat subscriber deletion via RevenueCat REST API (or clarify billing record retention under tax/store laws); warn users during deletion if an active App Store/Google Play subscription exists (since deleting an app account does not cancel store billing).

---

## 2. Medical Device & Healthcare Regulation (SaMD / Wellness Boundary)

- **Target Classification:** Maintain classification as a **general wellness / informational companion** (outside FDA 21st Century Cures Act § 520(o) device scope, EU MDR 2017/745, and UK MHRA SaMD) rather than a diagnostic/therapeutic medical device.
- **Code & Copy Guardrails:**
  - `supabase/functions/chat-orchestrator/index.ts` (line 85): Reframe system prompt from `"medically-accurate pregnancy assistant"` / `"medical advice"` to educational, supportive pregnancy information; keep mandatory healthcare-provider reminder.
  - `src/features/chat/screens/ChatScreen.tsx` (lines 140, 197) & `HomeScreen.tsx` (line 512): Review `"Doula & Wellness Guide"` / `"maternal doula companion"` positioning so users understand it is an AI software tool, not a licensed doula, midwife, or clinician.
  - `src/features/tracking/components/KickCounter.tsx` (line 138): `"10–12 kicks in 2 hours is healthy"` states a general guideline as a rule. Add a disclaimer that fetal movement baselines vary and any perceived decrease warrants immediate contact with a care provider regardless of count.
  - `supabase/functions/meal-scanner/index.ts` & `src/features/tracking/components/MealScanner.tsx`: `is_pregnancy_safe` / `safety_analysis` evaluates photos for listeria, raw food, mercury, alcohol, and caffeine. Add an explicit disclaimer that photo AI cannot detect hidden ingredients, cross-contamination, foodborne pathogens, pasteurization status, or personal allergies.
  - `supabase/functions/chat-orchestrator/helpers.ts` (`isUrgent` / `URGENT_NOTICE`): Keyword red-flag detector is a valuable safety net, but cannot catch all emergencies (negations trigger false positives; typos, paraphrasing, or non-English phrasing can miss). Never market the app as an emergency triage or monitoring tool; display a persistent emergency notice in chat (e.g., call local emergency services / OB-GYN immediately for urgent symptoms).
- **Mandatory In-App Medical Disclaimer:**
  - Show during onboarding/registration (with acknowledgment), accessible in Settings, and subtly visible in Chat & Meal Scanner.

---

## 3. Data Privacy & Health Data Compliance (GDPR, UK GDPR, CCPA/CPRA, US State Health Privacy, FTC HBNR)

- **Special Category / Sensitive Health Data Collected:**
  - Account identity: email, first name (`public.users`).
  - Reproductive/pregnancy status: `pregnancy_start_date`, derived gestational week & due date.
  - Medical/emergency details: `blood_type`, `emergency_contact`, onboarding health conditions & dietary preferences.
  - Continuous health logs: `hydration_logs`, `symptom_logs` (with severity), `meal_logs` (with safety analysis), `vitamin_logs`, `weight_logs`, `kick_logs`.
  - AI data: `chats`, `chat_history`, `user_memory.markdown_summary`, base64 meal photos (`meal-scanner`).
  - Device/billing data: RevenueCat subscriber ID (`user.id`), `ai_usage` counters, `edge_rate_limits` logs, local `avatarUri`.
- **Note on HIPAA vs. Consumer Health Laws:**
  - As a direct-to-consumer app (not acting on behalf of a HIPAA Covered Entity), HIPAA typically does not apply; however, **FTC Health Breach Notification Rule (HBNR)**, **Washington My Health My Data Act (MHMDA)**, **Nevada SB 370**, **California CCPA/CPRA** (Sensitive Personal Information), and **GDPR Art. 9 / UK GDPR** (Explicit Consent) *do* apply strictly.
- **Required Privacy Actions:**
  1. **Explicit Consent Flow:** Before collecting pregnancy/health data in `OnboardingScreen.tsx` (or at `RegisterScreen.tsx`), obtain separate, unbundled, affirmative consent for: (a) processing sensitive health/pregnancy data, (b) transmitting health context, chat prompts, and meal photos to third-party AI sub-processors, and (c) Terms & Privacy Policy acceptance. Record consent timestamp & policy version server-side.
  2. **Sub-Processor Contracts & Zero-Data-Retention (DPAs):**
     - Execute DPAs (and Standard Contractual Clauses / UK IDTA if transferring EEA/UK data to the US) with:
       - **Supabase** (DB, Auth, Edge Functions; choose region appropriately, e.g., EU or US)
       - **Google (Gemini API)** — ensure **paid API tier** with zero prompt/photo training retention (never free tier where prompts may be used for product improvement)
       - **Groq** (`openai/gpt-oss-120b` in `chat-orchestrator/helpers.ts`) — execute DPA & verify ZDR/no-training terms, or disable provider in `AIProviderSelector.tsx` until covered
       - **OpenAI** (currently deactivated in `AIProviderSelector.tsx` UI, still wired in `chat-orchestrator/helpers.ts`) — remove or cover with DPA before re-enabling
       - **RevenueCat** (subscription verification, receives Supabase `user.id`)
       - **Expo / EAS** (if/when `expo-notifications` push tokens are activated)
  3. **Data Subject Rights (DSARs):**
     - **Right of Access / Portability (GDPR Art. 15 & 20):** Add an `"Export My Data"` feature in `SettingsScreen.tsx` (JSON/CSV/PDF export of profile, memory notes, chats, and all 6 log tables).
     - **Right to Erasure (GDPR Art. 17 / MHMDA):** Keep one-tap `Delete Account`, fix `edge_rate_limits` cascade & RevenueCat deletion, and publish a **public web account-deletion request page** (required by Google Play).
     - **Right to Rectification & Restriction:** Users can already edit name, pregnancy start date, blood type, emergency contact, and `UserMemoryModal`; add deletion/editing for individual tracking logs if missing.
     - **Right to Withdraw Consent:** Allow withdrawing AI-processing consent (disabling AI chat/scan while preserving local tracking or exporting/deleting data).
  4. **Data Retention & Minimization Schedule:**
     - Define and document retention periods (e.g., active account lifetime, automatic purge of `edge_rate_limits` beyond 2x window already implemented, purge of inactive accounts, post-deletion backup expiry window, and confirm meal photos are processed transiently in memory by `meal-scanner` without persistent blob storage).
  5. **Security Controls & Encryption (`AGENTS.md`, `src/config/supabase.ts`, `src/stores/`):**
     - Session tokens use `expo-secure-store` (`src/config/supabase.ts`), while `authStore`, `trackingStore`, `chatStore`, `chatService` local caches, and `avatarUri` use unencrypted `AsyncStorage`. Evaluate encrypting local caches or implementing app lock/biometric lock for sensitive maternal health data, and document encryption-in-transit (TLS) + encryption-at-rest (Supabase/device) accurately.
     - Keep `console.log` stripped in production (`app/_layout.tsx` line 15) and scrub PII/health payloads from `console.warn`/`console.error` and any future crash reporting (e.g., Sentry PII scrubbing).
  6. **Incident & Breach Response Plan:**
     - Document 72-hour GDPR Art. 33 notification workflow and FTC HBNR (60-day / without unreasonable delay) + US state breach notification procedures.

---

## 4. AI Governance & Transparency (EU AI Act & Product Liability)

- **EU AI Act (Reg. (EU) 2024/1689) Art. 50 Transparency:**
  - Clearly label all AI-generated interactions (`ChatScreen.tsx`, `MealScanner.tsx`) as AI-generated outputs, not human medical professionals.
  - When users switch models in `AIProviderSelector.tsx` (Gemini vs. Groq), disclose which external AI provider processes their message/health context.
- **Content Moderation, Reporting & Auditability:**
  - Add a "Report inaccurate or unsafe AI response" action on `ChatBubble.tsx` and `MealScanner.tsx` results, plus version tracking of system prompts and safety rules (`URGENT_NOTICE`, `RED_FLAGS`).
- **Scope Boundary:**
  - Keep `chat-orchestrator` and `meal-scanner` non-diagnostic; avoid autonomous clinical scoring or automated medical decision-making (GDPR Art. 22).

---

## 5. App Store & Google Play Compliance

- **Apple App Store:**
  - **Guideline 1.4.1 (Medical):** Accurate non-diagnostic disclaimers + citations/sources for week-by-week info (`src/utils/pregnancy.ts`) and prenatal schedule (`PregnancyCalendarScreen.tsx`).
  - **Guideline 3.1.2 (Subscriptions):** Working Terms/Privacy links + clear auto-renewal/cancellation/trial copy in `paywall.tsx`.
  - **Guideline 5.1.1(v) (Account Deletion):** Maintain in-app deletion (`SettingsScreen.tsx`) and handle active subscription warning.
  - **Privacy Nutrition Labels & Permission Strings (`app.json`):** Update `NSCameraUsageDescription` / `NSPhotoLibraryUsageDescription` if needed to clearly disclose cloud AI meal-photo analysis; add `NSUserNotificationsUsageDescription` if push notifications are enabled.
- **Google Play:**
  - **Health Apps Declaration** in Play Console (pregnancy/nutrition wellness disclosures).
  - **Data Safety Form:** Disclose all collected health/personal data, encryption in transit, third-party sharing (Supabase, Google Gemini, Groq, RevenueCat), and deletion mechanism.
  - **External Web Account Deletion URL** matching in-app `delete-account`.
  - **Google Play Billing / Subscriptions Policy:** Accurate cancellation instructions (Google Play Subscriptions, not App Store).

---

## 6. Age Eligibility, Push Notifications & Future Features

- **Age Gate / Minors (COPPA, GDPR Art. 8, App Store Rating):**
  - Currently `RegisterScreen.tsx` has no age confirmation. Add a minimum-age confirmation (e.g., 16+ or 18+, or region-specific digital consent threshold) in sign-up and Terms of Service. Set appropriate App Store / Play Store age ratings (12+/16+ given health & generative AI content).
- **Push Notifications (`src/config/notifications.ts`, `reminders` table):**
  - Before enabling remote/local health reminders, obtain explicit notification opt-in and ensure lock-screen payloads do NOT reveal sensitive pregnancy/symptom/medication details by default.
- **Planned External AI Agent Access (`mem:project/future-plans` — `issue-agent-token`, `agent-api`, `agent_access_log`):**
  - Before shipping: add an explicit informed-consent screen explaining that external AI assistants (ChatGPT, Claude, etc.) operate under their own privacy policies once data is read; enforce strict `logs:read` scoping, short token TTL (≤ 90 days), instant revocation, and include `agent_tokens` / `agent_access_log` in `delete-account` and data export.

---

## 7. Corporate, Insurance & Intellectual Property Readiness

- **Business Entity & Insurance:** Form dedicated limited liability entity before public release; secure General Liability, Cyber/Privacy, and Tech E&O / Digital Health Errors & Omissions coverage.
- **Cross-Border Governance:** If serving EEA/UK users without an EU/UK establishment, assess **GDPR Art. 27 / UK GDPR Representative** requirement and Lead Supervisory Authority / ICO registration.
- **IP & Open-Source Licenses:**
  - Audit `package.json` dependencies (MIT, Apache-2.0, BSD, OFL-1.1 for `@expo-google-fonts/inter`) and add an in-app "Open Source Licenses" screen in `SettingsScreen.tsx`.
  - Verify trademark clearance for "NurtureAI" and "Nurture+"; add copyright & IP ownership clauses in Terms of Service.

---

## 8. Suggested Execution Phases

- **Phase 1 — Pre-Launch Legal & Code Fixes (Must-Have):**
  1. Remove/fix unsubstantiated claims in `paywall.tsx`, `settings.tsx`, `pregnancy-card.tsx`, `PregnancyCalendarScreen.tsx`.
  2. Draft & host Privacy Policy, Terms of Service, and Medical Disclaimer; wire links in `paywall.tsx`, `RegisterScreen.tsx`, `LoginScreen.tsx`, and `SettingsScreen.tsx`.
  3. Fix `paywall.tsx` subscription disclosures (iOS/Android copy, no fake fallback purchase state).
  4. Add age gate + explicit health/AI consent checkboxes in `RegisterScreen.tsx` / `OnboardingScreen.tsx` (with DB consent audit columns).
  5. Add Medical & AI Transparency disclaimers to Chat, Meal Scanner, Kick Counter, and Pregnancy Card; add AI response reporting.
  6. Fix `edge_rate_limits` cascade / `delete-account` completeness + RevenueCat deletion handling + web deletion request page.
  7. Execute DPAs & verify ZDR/no-training API tiers (Supabase, Google Gemini, Groq, RevenueCat).
- **Phase 2 — Store Submission & GDPR/CCPA Completeness:**
  1. Implement `"Export My Data"` (JSON/CSV) in `SettingsScreen.tsx`.
  2. Add `"Open Source Licenses"` attribution view in `SettingsScreen.tsx`.
  3. Complete App Store Privacy Nutrition Labels, Google Play Data Safety, and Google Play Health Apps Declaration.
  4. Finalize internal Breach Response & Data Retention SOPs; obtain Cyber/E&O insurance.
- **Phase 3 — Feature Expansion Legal Gates:**
  1. Privacy-safe lock-screen copy for `expo-notifications` reminders.
  2. Consent & third-party risk disclosures for planned `agent-api` / MCP integration (`mem:project/future-plans`).
