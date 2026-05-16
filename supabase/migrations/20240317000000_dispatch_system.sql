-- ============================================================
-- ZANIKA DISPATCH SYSTEM MIGRATION
-- Adds: is_busy to agents, dispatch status to pickups,
--       agent_requests table, Realtime publication, and
--       a PostGIS RPC for finding nearest available agents.
-- ============================================================

-- 1. Add dispatch fields to agents
ALTER TABLE public.agents
  ADD COLUMN IF NOT EXISTS is_busy BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS current_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS current_lng DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS phone TEXT;

-- 2. Expand pickups.status to include dispatch states
-- We replace the check constraint to support new values.
ALTER TABLE public.pickups DROP CONSTRAINT IF EXISTS pickups_status_check;
ALTER TABLE public.pickups ADD CONSTRAINT pickups_status_check CHECK (status IN (
  'SCHEDULED',
  'SEARCHING_AGENT',
  'AGENT_ASSIGNED',
  'EN_ROUTE',
  'ARRIVING',
  'COLLECTED',
  'COMPLETED',
  'AGENT_EN_ROUTE',
  'AT_SEGREGATION',
  'HANDED_TO_RECYCLER',
  'CLOSED',
  'CANCELLED',
  'FAILED'
));

-- Add realtime tracking fields to pickups
ALTER TABLE public.pickups
  ADD COLUMN IF NOT EXISTS pickup_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS pickup_lng DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS otp TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

-- 3. Create agent_requests table for dispatch queue
CREATE TABLE IF NOT EXISTS public.agent_requests (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pickup_id     UUID NOT NULL REFERENCES public.pickups(id) ON DELETE CASCADE,
  agent_id      UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  status        TEXT NOT NULL DEFAULT 'PENDING'
                CHECK (status IN ('PENDING', 'ACCEPTED', 'REJECTED', 'TIMEOUT')),
  expires_at    TIMESTAMPTZ NOT NULL,
  created_at    TIMESTAMPTZ DEFAULT now()
);

-- 4. Performance indexes
CREATE INDEX IF NOT EXISTS idx_agents_status_is_busy   ON public.agents(status, is_busy);
CREATE INDEX IF NOT EXISTS idx_agents_location_gist    ON public.agents USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_pickups_dispatch_status ON public.pickups(status);
CREATE INDEX IF NOT EXISTS idx_agent_requests_agent_id ON public.agent_requests(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_requests_pickup_id ON public.agent_requests(pickup_id);
CREATE INDEX IF NOT EXISTS idx_agent_requests_status   ON public.agent_requests(status);

-- 5. Trigger to auto-update pickups.updated_at on any row change
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS pickups_updated_at ON public.pickups;
CREATE TRIGGER pickups_updated_at
  BEFORE UPDATE ON public.pickups
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. PostGIS RPC: find nearest ONLINE + not busy agents
-- Returns up to `p_limit` agents sorted by distance ASC, rating DESC.
CREATE OR REPLACE FUNCTION public.find_nearest_available_agents(
  p_lat   DOUBLE PRECISION,
  p_lng   DOUBLE PRECISION,
  p_limit INTEGER DEFAULT 3
)
RETURNS TABLE (
  agent_id     UUID,
  name         TEXT,
  phone        TEXT,
  rating       NUMERIC,
  distance_m   DOUBLE PRECISION,
  current_lat  DOUBLE PRECISION,
  current_lng  DOUBLE PRECISION
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    a.id                                                          AS agent_id,
    a.name                                                        AS name,
    a.phone                                                       AS phone,
    a.rating                                                      AS rating,
    ST_Distance(
      a.location::geography,
      ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography
    )                                                             AS distance_m,
    a.current_lat::DOUBLE PRECISION                               AS current_lat,
    a.current_lng::DOUBLE PRECISION                               AS current_lng
  FROM public.agents a
  WHERE
    a.status = 'ONLINE'
    AND a.is_busy = false
    AND a.location IS NOT NULL
  ORDER BY distance_m ASC, a.rating DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql STABLE;

-- 7. Atomic accept pickup RPC (prevents race conditions)
-- Returns success = true only if this agent is the first to claim it.
CREATE OR REPLACE FUNCTION public.accept_pickup_atomic(
  p_pickup_id UUID,
  p_agent_id  UUID,
  p_request_id UUID
)
RETURNS JSONB AS $$
DECLARE
  v_pickup  RECORD;
  v_result  JSONB;
BEGIN
  -- Lock the pickup row exclusively
  SELECT * INTO v_pickup
  FROM public.pickups
  WHERE id = p_pickup_id
  FOR UPDATE;

  -- Only proceed if still searching
  IF v_pickup.status <> 'SEARCHING_AGENT' THEN
    RETURN jsonb_build_object('success', false, 'reason', 'already_assigned');
  END IF;

  -- Update pickup
  UPDATE public.pickups
  SET status   = 'AGENT_ASSIGNED',
      agent_id = p_agent_id
  WHERE id = p_pickup_id;

  -- Mark agent as busy
  UPDATE public.agents
  SET is_busy = true
  WHERE id = p_agent_id;

  -- Accept this request
  UPDATE public.agent_requests
  SET status = 'ACCEPTED'
  WHERE id = p_request_id;

  -- Reject all other PENDING requests for same pickup
  UPDATE public.agent_requests
  SET status = 'REJECTED'
  WHERE pickup_id = p_pickup_id
    AND id <> p_request_id
    AND status = 'PENDING';

  RETURN jsonb_build_object('success', true);
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'reason', SQLERRM);
END;
$$ LANGUAGE plpgsql;

-- 8. Enable Supabase Realtime on dispatch tables
-- Run in Supabase SQL Editor or via the Supabase Dashboard:
ALTER PUBLICATION supabase_realtime ADD TABLE public.pickups;
ALTER PUBLICATION supabase_realtime ADD TABLE public.agent_requests;
ALTER PUBLICATION supabase_realtime ADD TABLE public.agents;
