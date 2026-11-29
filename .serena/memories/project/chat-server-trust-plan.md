# Plan: stop chat-orchestrator trusting client-supplied history (2026-11-29)

**Status:** planned, not started. Found in the prompt-injection audit of 2026-11-29. chat-orchestrator v19 already has the cheap mitigations: memory facts are forced to one line (≤300 chars), `<user_notes>`/`<health_context>` are fenced, and the prompt says tool results are data.

## Problem
- The server builds the model conversation from `body.messages`, which the app sends — **including `assistant` turns**. A user can forge earlier AI replies (or a fake `health_context`) to weaken the safety prompt for themselves, or use the endpoint as a general LLM within the rate/weekly limits.
- Even if the server read history from the DB, the **app writes assistant rows itself** (`chatService.saveAndReturnAIResponse`), and the `chat_history` INSERT policy only checks `user_id` + chat ownership, not `role`. So forged assistant rows can be stored too.
- Impact is limited to the caller's own account: tools are bound to the JWT user id, RLS covers all tables, and there are no outbound tools. This is integrity/abuse, not a data leak.

## Target design
1. **Server owns the conversation.** The app sends `{ chat_id, content, provider, model, utc_offset_minutes, replace_last_turn? }`, and the server does the rest:
   - Verify the chat belongs to the caller (`chats` select via the user's JWT client; RLS returns nothing otherwise).
   - If `replace_last_turn`: delete the latest user row and everything after it (moves today's client-side `regenerateMessage` delete to the server).
   - Insert the user row (user's JWT client; the policy allows role `user`).
   - Load the last `MAX_HISTORY` rows from `chat_history` for that chat, ordered by `created_at`. Ignore `body.messages`.
   - Build health context server-side: port `trackingService.getAggregatedAIContext` (7-day symptoms/meals/water/vitamins, last 3 weights/kicks) and ignore `body.health_context`.
   - Call the model, then insert the assistant row (`content`, `tool_call_hint`, `suggested_questions`) and return both saved rows (real ids, so no temp `user-…`/`ai-…` ids in the app).
2. **Who may write assistant rows.** Tighten the `chat_history` INSERT policy to `role = 'user'`. The function writes assistant rows with a **service-role client used only for that one insert**, with `user_id = verified caller` and the already-verified `chat_id`. No UPDATE policy exists on `chat_history`, so stored replies stay immutable for users. Keep the DELETE policy, which regenerate/edit need.
3. **App.** `chatService.sendMessage`/`regenerateMessage` become one `invokeFunction` call. Drop the client inserts of user/assistant rows, and cache the returned rows in AsyncStorage as today. `useChat` keeps the optimistic UI and replaces it with the returned rows.

## Rollout order (old app builds must keep working)
1. Deploy a function that accepts **both** payloads: new `chat_id` mode, and the old `messages` mode while old builds exist. The old mode stays fenced/limited as today.
2. Ship the app using `chat_id` mode.
3. Once old builds are gone, add the migration: INSERT policy `role = 'user'`. Then remove `messages` mode from the function.
   - Applying the policy earlier breaks old builds: their assistant inserts fail and replies are not saved.

## Checks
- Helper test for payload validation (`chat_id` uuid, content length, `replace_last_turn` boolean).
- Manual: a REST insert of `role: 'assistant'` with a user JWT is rejected after step 3; a forged `messages`/`health_context` body has no effect in `chat_id` mode; send, regenerate and edit still work.
- Legal sync: same data stored, so no policy text change is expected. Re-check the Privacy Policy wording on where chat data is written, and the export/delete-account paths (same tables).

## Related known items (separate decisions)
- `isPremium` fails open when RevenueCat errors, and `checkRateLimit` fails open on RPC errors. Both are deliberate (`ponytail:` comments in `_shared/auth.ts`).
- `sanitizeInput` is a delimiter blocklist, not a security boundary.
