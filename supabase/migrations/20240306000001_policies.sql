-- Row Level Security (RLS) Policies for Zanika

-- Enable RLS on all tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.waste_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pickups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recyclers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.impact_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

-- 1. USERS
-- Admin can do everything
CREATE POLICY "Admins full access on users" ON public.users
  FOR ALL TO authenticated USING (auth.jwt() ->> 'role' = 'ADMIN');

-- Users can read their own profile
CREATE POLICY "Users can read own profile" ON public.users
  FOR SELECT TO authenticated USING (auth.uid() = id);

-- Users can update their own profile
CREATE POLICY "Users can update own profile" ON public.users
  FOR UPDATE TO authenticated USING (auth.uid() = id);


-- 2. AGENTS
-- Admin can do everything
CREATE POLICY "Admins full access on agents" ON public.agents
  FOR ALL TO authenticated USING (auth.jwt() ->> 'role' = 'ADMIN');

-- Agents can read their own profile
CREATE POLICY "Agents can read own profile" ON public.agents
  FOR SELECT TO authenticated USING (auth.uid() = id);

-- Agents can update their own status/location
CREATE POLICY "Agents can update own status" ON public.agents
  FOR UPDATE TO authenticated USING (auth.uid() = id);


-- 3. ZONES
-- Everyone can read active zones
CREATE POLICY "Anyone can read active zones" ON public.zones
  FOR SELECT TO authenticated USING (is_active = true);

-- Admin can do everything
CREATE POLICY "Admins full access on zones" ON public.zones
  FOR ALL TO authenticated USING (auth.jwt() ->> 'role' = 'ADMIN');


-- 4. USER ADDRESSES
-- Users can manage their own addresses
CREATE POLICY "Users can manage own addresses" ON public.user_addresses
  FOR ALL TO authenticated USING (auth.uid() = user_id);


-- 5. WASTE CATEGORIES
-- Everyone can read active categories
CREATE POLICY "Anyone can read active categories" ON public.waste_categories
  FOR SELECT TO authenticated USING (is_active = true);

-- Admin can do everything
CREATE POLICY "Admins full access on categories" ON public.waste_categories
  FOR ALL TO authenticated USING (auth.jwt() ->> 'role' = 'ADMIN');


-- 6. PICKUPS
-- Customers can read their own pickups
CREATE POLICY "Customers can read own pickups" ON public.pickups
  FOR SELECT TO authenticated USING (auth.uid() = customer_id);

-- Customers can create pickups
CREATE POLICY "Customers can create pickups" ON public.pickups
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = customer_id);

-- Agents can read assigned pickups
CREATE POLICY "Agents can read assigned pickups" ON public.pickups
  FOR SELECT TO authenticated USING (auth.uid() = agent_id);

-- Agents can update assigned pickups (status change)
CREATE POLICY "Agents can update assigned pickups" ON public.pickups
  FOR UPDATE TO authenticated USING (auth.uid() = agent_id);

-- Admin can do everything
CREATE POLICY "Admins full access on pickups" ON public.pickups
  FOR ALL TO authenticated USING (auth.jwt() ->> 'role' = 'ADMIN');


-- 7. RECYCLERS
-- Admin can manage recyclers
CREATE POLICY "Admins full access on recyclers" ON public.recyclers
  FOR ALL TO authenticated USING (auth.jwt() ->> 'role' = 'ADMIN');

-- Agents can see recyclers to hand off waste
CREATE POLICY "Agents can see recyclers" ON public.recyclers
  FOR SELECT TO authenticated;


-- 8. IMPACT LOGS
-- Users can see their own impact logs
CREATE POLICY "Users can read own impact logs" ON public.impact_logs
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- Admin full access
CREATE POLICY "Admins full access on impact_logs" ON public.impact_logs
  FOR ALL TO authenticated USING (auth.jwt() ->> 'role' = 'ADMIN');


-- 9. PAYMENTS
-- Users can see their own payments
CREATE POLICY "Users can read own payments" ON public.payments
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- Admin full access
CREATE POLICY "Admins full access on payments" ON public.payments
  FOR ALL TO authenticated USING (auth.jwt() ->> 'role' = 'ADMIN');


-- 10. SUPPORT TICKETS
-- Users can manage their own tickets
CREATE POLICY "Users can manage own tickets" ON public.support_tickets
  FOR ALL TO authenticated USING (auth.uid() = user_id);

-- Admin full access
CREATE POLICY "Admins full access on tickets" ON public.support_tickets
  FOR ALL TO authenticated USING (auth.jwt() ->> 'role' = 'ADMIN');
