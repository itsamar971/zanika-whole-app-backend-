-- Add phone columns to agents and recyclers
ALTER TABLE public.agents ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.recyclers ADD COLUMN IF NOT EXISTS phone TEXT;
