# Local Supabase database tests

Run from the repository root:

```sh
npm run test:db
# or, without npm:
bash scripts/test-db.sh
```

The runner requires Docker and the Supabase CLI from `node_modules` (or `PATH`). It starts only local dependencies that are not already running, resets the explicitly local `pregnancy-helper-tests` database, runs the two pgTAP files, and removes a stack that it started. It does not stop other projects or use `--linked`.

It never touches a stack it did not start: if a local stack is already running, the runner exits `2` (skipped) and asks you to stop it first — `supabase stop --project-id pregnancy-helper-tests` — so your own rows cannot be reset by a test run. `supabase/config.toml` pins that project id, so `supabase start` in this repository creates exactly that stack; `supabase link` rewrites `project_id` in that tracked file, so revert it before committing.

The auth container is deliberately excluded: the `auth` schema and `auth.users` come from the Postgres image itself, and the fixtures omit `email_confirmed_at` because `auth.users.confirmed_at` is a generated column that cannot be inserted.

Each file declares an exact pgTAP plan (for example `plan(103)`). Adding or removing an assertion means updating the plan, otherwise the suite fails with "you planned N tests but ran M". Helpers must return their TAP lines (`RETURN NEXT is(...)` in a `SETOF text` function): a `PERFORM` discards the line, and the test numbering then skips ahead and the file is reported as broken.

CLI startup, status, reset, and diagnostic output is captured because it can contain generated local keys or connection strings. No `.env` file or hosted credential is needed. Each SQL test rolls back its own fixtures as an additional safeguard.

## Coverage

- Two authenticated users and `anon`: read, insert, update, and delete behavior for profiles, memory, chats, messages, reminders, all six tracking tables, usage counters, and rate-limit storage.
- Public read-only `domain_knowledge` access.
- Profile column grants for billing, identity, timestamps, emergency fields, and onboarding consent fields.
- Chat/message ownership, including rejection of an owned `user_id` paired with someone else's `chat_id`.
- Usage RPC increments and reads, per-user isolation, direct-write denial, and anonymous execute denial.
- Per-user/per-endpoint rate limits, denied-request logging behavior, stale-entry pruning, direct table denial, and anonymous execute denial.
- Check, not-null, unique, and foreign-key constraints, plus chat-to-message cascades.
- `auth.users` deletion cascades through every owned table while preserving the second user's data.

## Deliberate boundary

Account deletion is tested at its real Postgres boundary by deleting `auth.users`, which is the final operation in the `delete-account` Edge Function. The HTTP function, JWT issuance, and best-effort RevenueCat API deletion are not exercised by this SQL suite. No external AI, billing, email, or production service is contacted.

If Docker is unavailable, the runner exits with a clear "not run" message rather than reporting success. Exit codes: `0` passed, `1` failed, `2` skipped (Docker or the Supabase CLI unavailable) — the CI job fails on `2` too, because a skipped run has checked nothing.
