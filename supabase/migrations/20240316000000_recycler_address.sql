-- Add missing address and phone columns to recyclers
ALTER TABLE public.recyclers ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE public.recyclers ADD COLUMN IF NOT EXISTS phone TEXT;

-- Ensure phone exists on agents
ALTER TABLE public.agents ADD COLUMN IF NOT EXISTS phone TEXT;
