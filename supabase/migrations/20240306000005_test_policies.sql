-- Add self-provisioning policies for testing
CREATE POLICY "Users can insert own addresses" ON public.user_addresses
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Agents can insert own profile" ON public.agents
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
