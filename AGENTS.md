# AGENTS — Universal Instructions for AI Coding Agents

This file (`AGENTS.md`) defines custom, persistent rules and instructions for **any** AI coding agent working in this repository (e.g., Claude Code, Codex, Cursor, Copilot, Gemini CLI, OpenCode, or others). Every agent should read and strictly follow these instructions across all conversations and tasks within this workspace.

## Custom Rules & Coding Standards
- **RESTRICT ACCESS TO .ENV**: The AI agent MUST NEVER read, open, view, grep, search, or print the contents of `.env` or any file containing secret API keys or credentials. Treat `.env` as strictly confidential and restricted. Never disclose or inspect secrets.
- **Never commit secrets**: API keys, tokens, and credentials must never appear in code, logs, commits, or migration files. Server-side logic (e.g., Supabase edge functions) should handle anything requiring elevated access.
- **Icons**: Use only `phosphor-react-native` icons for app iconography. Do not use emoji, Unicode pictographs, or other icon libraries as icons; render the appropriate Phosphor icon component instead.
- **Typography**: Use **Inter** only (minimum `11px`). Define and reuse tokens in `src/theme/typography.ts` — see `docs/TYPOGRAPHY.md`. Always render UI copy with `<Text variant="..." weight="...">` from `@/theme/restyleComponents` (never import `Text` from `react-native`, never pass `fontWeight`, never hardcode `fontFamily`, `fontSize`, or `lineHeight` outside `src/theme/`). For `TextInput` or `StyleSheet`, spread `inputTextStyle`, `tabBarLabelStyle`, or `TYPE_SCALE.*` from `@/theme`. Enforced by `src/theme/typography.test.ts`.
- **Colours**: Never hand-type a colour (`#...`, `rgba()`, named) outside `src/theme/`. Actions, selection and AI use `primary*`. A tracker (water, vitamins, nutrition, weight, kicks, symptoms, glucose, blood pressure) takes its colour and icon only from `FEATURES` in `src/theme/features.ts` or `<FeatureIcon>`. `success`/`warning`/`error` mean status only. See `docs/COLORS.md`; enforced by `src/theme/colors.test.ts`.
- **Comments**: Comment only the important, non-obvious *why* (platform quirks, regression traps, deliberate shortcuts). Do not restate what the code already says, repeat type names, or leave commented-out code. Remove existing redundant comments when touching a file.
- **Legal & Compliance Sync**: Whenever you add, modify, or remove features involving user data collection/tables, third-party AI providers or sub-processors, subscriptions/billing, health/wellness claims, device permissions, or open-source dependencies, always update the corresponding legal & compliance artifacts in the same change—specifically `src/content/legalDocuments.ts` (Terms, Privacy Policy, Medical & AI Disclaimer, Open Source Licenses, and `LEGAL_POLICY_VERSION` when policy text changes), consent/disclaimer UIs, `supabase/functions/delete-account` and data export in `app/(modals)/settings.tsx`, and permission descriptions in `app.json`.
- **Keep Tests In Sync**: When you add or change an important feature (screen, store, service, hook, edge function, or database/RLS rule), update or add the matching test in the same change — the feature lands with the test that would fail without it. If the intended behaviour changed, fix the test to match the new behaviour; never delete or weaken a test just to make the suite green.
- Example: "Ensure all React components use function declarations, not arrow functions."

## Working in This Repository
- Keep changes consistent with the existing structure, naming, and style of the codebase.
- Treat unfamiliar files or code as potential user work — investigate before modifying or deleting.
- Prefer small, focused changes with clear commit messages.

## Verification
- Run `npm run typecheck` before considering TypeScript/JavaScript changes complete.
- Run `npm test` for app/store/service changes, `npm run test:edge` and `npm run check:edge` for edge-function changes, and `npm run test:db` for database/RLS changes (needs Docker; it reports "not run" and exits `2` without it — `2` means skipped, `1` means failed).
- There is no lint script; report known unverified areas instead of assuming checks passed.

## OpenCode Agents
- Project-local OpenCode agents live in `.opencode/agents/`. They are bound by this file: every rule above applies to them, and their own prompt must say so — an OpenCode subagent starts with a fresh context and does not inherit the parent session's instructions.
- A read-only agent (`permission.edit: deny`, `permission.bash: deny`) stays read-only. Never route around its denied permissions with another tool, and never use it to collect secrets.
- Never read, open, grep or print `.env` or any credential file — not even to "check" a variable. Use placeholder values in test fixtures instead.
- Agents must not push, post, or open or merge a pull/merge request without the user's explicit go-ahead; report the diff and the verification results instead.
- Report what was checked and what was not. An agent that could not run a check says so plainly instead of implying it passed.
