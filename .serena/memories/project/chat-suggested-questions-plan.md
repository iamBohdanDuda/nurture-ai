# Chat: structured reply with suggested questions — plan (2026-11-29)

**Status:** implemented 2026-11-29; migration `20261129014747` applied to the remote DB (history matches); `chat-orchestrator` deployed to project `uqangbwakarvwrwassdt`; typecheck + helpers test pass; independent review APPROVED; live smoke test pending (needs a signed-in app message).
**Goal:** every AI chat reply is a single model response containing `answer` + `suggested_questions`; the app shows the answer in the bubble and the questions as tappable buttons under the newest AI message.

## Provider reality (verified against live docs, 2026-11-29)

| Provider | Strict schema + tools in one request? | How we enforce |
|---|---|---|
| Gemini `gemini-3.1-flash-lite` | Yes — Gemini 3 series, *preview*: `generationConfig.responseMimeType: "application/json"` + `responseJsonSchema` + `tools` | Native |
| Groq `openai/gpt-oss-120b` | No — "Streaming and tool use are not currently supported with Structured Outputs" | System-prompt contract + parser |
| OpenAI `gpt-4o-mini` (disabled in UI) | Docs recommend function-calling strict mode; `response_format` + tools in one Chat Completions call not documented | System-prompt contract + parser (no request change) |

"One pass" = `answer` and `suggested_questions` come from the same model response. The tool loop still makes multiple API calls when tools are used.

## Architecture

1. **Prompt contract** (`buildSystemPrompt`, chat-orchestrator): reply only with `{"answer": "...", "suggested_questions": ["..."]}`, no fences/prose, 2–3 short questions, `[]` if nothing fits. Tools first, JSON only on the final reply.
2. **Native enforcement (Gemini only):** `REPLY_JSON_SCHEMA` (answer string, suggested_questions string[] maxItems 3, both required, `additionalProperties: false`). If Gemini returns **400**, log and retry that round without the schema (preview-feature safety net).
3. **Parser** (`helpers.ts`, pure + tested): `parseReply(text)` → `{ answer, suggestedQuestions }`. Tries raw JSON → fenced JSON → first `{`…last `}`. Sanitizes questions (strings only, trimmed, max 3, max 120 chars). Truncated JSON → salvage partial `"answer"`, append `…` only if the string itself was cut. Never leaks raw JSON to the UI.
4. **Model functions return `{ text, truncated }`** so the parser (not string concatenation) decides about the ellipsis.
5. **Orchestrator response:** `{ reply: answer, suggested_questions, tool_call_hint, provider, model }`. `URGENT_NOTICE` still prepends outside the JSON.
6. **Persistence:** `chat_history.suggested_questions TEXT[]` (new migration). Needed because `useChatMessages` reloads rows from DB; otherwise buttons vanish on restart. Export (`select('*')`) and delete-account already cover the column — no legal copy change.

## File changes

- `supabase/functions/chat-orchestrator/helpers.ts` — `parseReply`, `MAX_QUESTIONS`.
- `supabase/functions/chat-orchestrator/helpers.test.ts` — parser cases (valid/fenced/prose/truncated/plain/bad types/>3).
- `supabase/functions/chat-orchestrator/index.ts` — prompt block, `REPLY_JSON_SCHEMA`, Gemini `generationConfig` + 400 fallback, `{ text, truncated }` returns, `parseReply` wiring; empty answer throws (502) rather than showing raw JSON.
- `supabase/migrations/20261129014747_add_chat_suggested_questions.sql` — `ALTER TABLE public.chat_history ADD COLUMN IF NOT EXISTS suggested_questions TEXT[];`
- `src/types/database.ts` — column in Row/Insert/Update.
- `src/types/common.ts` — `ChatMessageUI.suggestedQuestions?: string[]`.
- `src/features/chat/services/chatService.ts` — invoke result type, pass to `saveAndReturnAIResponse`, insert.
- `src/features/chat/hooks/useChat.ts` — map row → UI.
- `src/features/chat/screens/ChatScreen.tsx` — forward in `toGiftedMessage`, pass `onQuestionPress` + `isLatest` to `ChatBubble`.
- `src/features/chat/components/MessageSuggestions.tsx` — chip list (new, keeps ChatBubble within size guidelines).
- `src/features/chat/components/ChatBubble.tsx` — renders the chips under the newest AI message. Reuses existing `handleSuggestedQuestion` (sends immediately).

## Verification

1. `node supabase/functions/chat-orchestrator/helpers.test.ts` → `helpers ok`
2. `npm run typecheck` → clean (note: tsconfig excludes `supabase/**`, so the edge function is only covered by the Node test)
3. Independent reviewer subagent: **APPROVE, no blocking findings** (round 1 and final round 2 after the delta). Applied after review: error logging on a failed AI insert, double-encoded JSON support, unusable-reply guard, question dedupe, `Array.isArray` guard in ChatBubble, narrower Gemini 400 retry (requires `/schema/i`), chips hidden at the free limit, `key={question}`, extra tests.
   Kept on purpose: chips only under the newest *message* (they hide while a send is pending), `TouchableOpacity` (the repo `Touchable` primitive drops accessibility props), `MAX_OUTPUT_TOKENS = 1024`.
   Residual risk (reviewer, unverifiable locally): the narrowed 400 retry depends on Google's error message containing "schema". Google's unknown-field/invalid-value errors name `responseJsonSchema`, so it should match — confirm on the first deployed message.
4. **Unverified until deploy:** real Gemini `responseJsonSchema` + tools behavior (needs edge-function deploy + keys; `.env` is off-limits). The 400 fallback keeps chat working; final proof is one message after deploy.

**Deploy order:** apply the migration before shipping the app build — the client inserts `suggested_questions` on every assistant message, so an unmigrated database silently drops AI replies (now logged as a warning).

## Current state (2026-11-29, supersedes the schema approach above)

- Server: replies come through a `respond_to_user` tool (`answer`, `suggested_questions`), not `REPLY_JSON_SCHEMA`. Gemini rounds use `functionCallingConfig.mode: 'ANY'`. A plain-text reply (Groq, or Gemini despite ANY) is used as the answer with no chips — no second model call. `forceGeminiReply`/`forceOpenAIReply` only run when the tool budget is exhausted. `MAX_OUTPUT_TOKENS = 2048`; "did not return respond_to_user" errors include the finish reason.
- Client: chat list is **inverted** again (newest first, opens at the bottom). After the reply lands, `ChatScreen` scrolls once with `scrollToIndex({ index: 1, viewPosition: 1 })` so the user's message sits at the top. The empty state needs `scaleY: -1` (gifted-chat doesn't flip it back).
- `useChat`: `isMidSendRef` clears right after the reply (the old 2 s window dropped sends/chip taps); the post-send refetch then syncs DB ids. The chat list empties while a chat loads, so the loader shows.
- Regenerate is offered on the latest user message only (it deletes that turn and everything after it).

## Open / later

- Buttons only on the newest AI message (chosen to avoid clutter). Alternative: every historical message.
- No retry/regeneration UI, no streaming changes.
- If Groq JSON compliance proves poor in practice, the fallback is a `respond_to_user` tool with a strict parameter schema (still one model turn).
