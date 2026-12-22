-- AI-proposed glucose / blood pressure logs awaiting user confirmation in chat.
-- The image is processed transiently by chat-orchestrator; only the extracted
-- values live here until the user confirms or dismisses the card.
CREATE TABLE IF NOT EXISTS public.health_log_proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  chat_id UUID NOT NULL REFERENCES public.chats(id) ON DELETE CASCADE,
  message_id UUID REFERENCES public.chat_history(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('glucose', 'blood_pressure')),
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_health_log_proposals_chat
  ON public.health_log_proposals (chat_id, message_id);

ALTER TABLE public.health_log_proposals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own health log proposals."
  ON public.health_log_proposals FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own health log proposals."
  ON public.health_log_proposals FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own health log proposals."
  ON public.health_log_proposals FOR UPDATE USING (auth.uid() = user_id);
