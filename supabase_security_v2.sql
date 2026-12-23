-- =============================================================================
-- STEAV Security Monitor v2 Migration
-- Adds:
--   1. public.blocked_ips (persistent IP denylist with optional expiry & Cloudflare rule ID)
--   2. Incident triage columns on public.security_events
--   3. Supabase Realtime publication for live Security Monitor streaming
-- Run once in Supabase SQL Editor. Safe to re-run (idempotent).
-- =============================================================================

-- 1. Persistent IP Denylist Table
CREATE TABLE IF NOT EXISTS public.blocked_ips (
  ip TEXT PRIMARY KEY,
  reason TEXT NOT NULL DEFAULT 'Blocked from Admin Security Monitor',
  blocked_by TEXT,
  expires_at TIMESTAMPTZ,
  cloudflare_rule_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_blocked_ips_expires_at
  ON public.blocked_ips (expires_at);

ALTER TABLE public.blocked_ips ENABLE ROW LEVEL SECURITY;

-- Strict deny-all for anon/authenticated; only service_role (server APIs) can read/write
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'blocked_ips' AND policyname = 'service_role_full_access_blocked_ips'
  ) THEN
    CREATE POLICY service_role_full_access_blocked_ips
      ON public.blocked_ips
      FOR ALL
      TO service_role
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;

-- 2. Incident Triage Workflow Columns on security_events
ALTER TABLE public.security_events
  ADD COLUMN IF NOT EXISTS triage_status TEXT NOT NULL DEFAULT 'OPEN';

ALTER TABLE public.security_events
  ADD COLUMN IF NOT EXISTS triage_note TEXT;

ALTER TABLE public.security_events
  ADD COLUMN IF NOT EXISTS triaged_by TEXT;

ALTER TABLE public.security_events
  ADD COLUMN IF NOT EXISTS triaged_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_security_events_triage_status
  ON public.security_events (triage_status);

-- 3. Enable Supabase Realtime on security_events for live SOC streaming
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.security_events;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;
