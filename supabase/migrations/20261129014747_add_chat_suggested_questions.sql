-- AI replies are stored as answer + follow-up questions so the buttons survive an app restart.
ALTER TABLE public.chat_history ADD COLUMN IF NOT EXISTS suggested_questions TEXT[];
