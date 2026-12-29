-- ============================================================================
-- MIGRASI LOG PEMAKAIAN & KUOTA FITUR PRO AI (MULTI-TENANT)
-- Idempoten: aman dijalankan ulang di database mana pun
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  feature TEXT NOT NULL CHECK (feature IN ('scan_stt', 'assistant', 'verify_pod', 'verify_payment')),
  input_mode TEXT NOT NULL CHECK (input_mode IN ('image', 'text')),
  model TEXT NOT NULL,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('success', 'error')),
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_quota
  ON public.ai_usage_logs (company_id, feature, status, created_at DESC);

ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ai_usage_logs_tenant_select" ON public.ai_usage_logs;
CREATE POLICY "ai_usage_logs_tenant_select"
  ON public.ai_usage_logs FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_master_admin = TRUE AND p.is_active = TRUE
    )
    OR EXISTS (
      SELECT 1 FROM public.company_memberships cm
      WHERE cm.user_id = auth.uid() AND cm.company_id = ai_usage_logs.company_id
    )
  );

DROP POLICY IF EXISTS "ai_usage_logs_tenant_insert" ON public.ai_usage_logs;
CREATE POLICY "ai_usage_logs_tenant_insert"
  ON public.ai_usage_logs FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_master_admin = TRUE AND p.is_active = TRUE
    )
    OR EXISTS (
      SELECT 1 FROM public.company_memberships cm
      WHERE cm.user_id = auth.uid() AND cm.company_id = ai_usage_logs.company_id
    )
  );
