-- Create missing tables as per requirements

-- 1. admin_users (can be separate or a view, but let's make it a table if explicitly asked)
-- Actually, the users table already handles ADMIN role. 
-- But if a separate table is needed:
CREATE TABLE IF NOT EXISTS public.admin_users (
  id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  can_manage_agents BOOLEAN DEFAULT true,
  can_view_analytics BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 2. pickup_status_logs
CREATE TABLE IF NOT EXISTS public.pickup_status_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pickup_id UUID REFERENCES public.pickups(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  changed_by UUID REFERENCES public.users(id),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable Realtime for pickups if not already enabled
-- Note: This is usually done in the Supabase UI, but some extensions allow it via SQL
-- ALTER PUBLICATION supabase_realtime ADD TABLE pickups;
