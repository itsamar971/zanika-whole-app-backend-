-- Storage Buckets for Zanika

-- 1. agent_documents - Private bucket for agent verification documents
INSERT INTO storage.buckets (id, name, public) VALUES ('agent_documents', 'agent_documents', false);

-- 2. waste_photos - Public bucket for pickup photos (so customers and agents can see them)
INSERT INTO storage.buckets (id, name, public) VALUES ('waste_photos', 'waste_photos', true);

-- 3. category_icons - Public bucket for waste category icons
INSERT INTO storage.buckets (id, name, public) VALUES ('category_icons', 'category_icons', true);

-- POLICIES FOR STORAGE
-- agent_documents (Private)
-- Admin can do everything
CREATE POLICY "Admins full access on agent_documents" ON storage.objects
  FOR ALL TO authenticated USING (bucket_id = 'agent_documents' AND (auth.jwt() ->> 'role' = 'ADMIN'));

-- Agents can upload/read their own documents
CREATE POLICY "Agents can manage own documents" ON storage.objects
  FOR ALL TO authenticated USING (bucket_id = 'agent_documents' AND (storage.foldername(name))[1] = auth.uid()::text);


-- waste_photos (Public)
-- Authenticated users can upload to waste_photos
CREATE POLICY "Auth users can upload waste photos" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'waste_photos');

-- Everyone can read waste photos
CREATE POLICY "Anyone can view waste photos" ON storage.objects
  FOR SELECT TO public USING (bucket_id = 'waste_photos');


-- category_icons (Public)
-- Everyone can read category icons
CREATE POLICY "Anyone can view category icons" ON storage.objects
  FOR SELECT TO public USING (bucket_id = 'category_icons');

-- Only admin can manage category icons
CREATE POLICY "Only admin can manage category icons" ON storage.objects
  FOR ALL TO authenticated USING (bucket_id = 'category_icons' AND (auth.jwt() ->> 'role' = 'ADMIN'));
