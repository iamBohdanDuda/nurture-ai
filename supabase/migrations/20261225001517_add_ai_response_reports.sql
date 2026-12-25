-- AI replies a user reported from chat, kept for safety review.
-- Deleting the chat only clears message_id: `content` keeps the text that was reported.
CREATE TABLE IF NOT EXISTS public.ai_response_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message_id UUID REFERENCES public.chat_history(id) ON DELETE SET NULL,
  content TEXT NOT NULL CHECK (char_length(content) BETWEEN 1 AND 20000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_response_reports_user
  ON public.ai_response_reports (user_id, created_at DESC);

ALTER TABLE public.ai_response_reports ENABLE ROW LEVEL SECURITY;

-- Readable by the owner for "Export My Data". No UPDATE or DELETE policy: a report stays as it was sent.
CREATE POLICY "Users can view own AI response reports."
  ON public.ai_response_reports FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own AI response reports."
  ON public.ai_response_reports FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND (
      message_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.chat_history
        WHERE chat_history.id = message_id AND chat_history.user_id = auth.uid()
      )
    )
  );
