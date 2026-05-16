-- Add phone column to public.users and make email nullable for agent phone-only accounts
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.users ALTER COLUMN email DROP NOT NULL;

-- Create a unique index on phone that only applies to non-null values
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone ON public.users(phone) WHERE phone IS NOT NULL;

-- Also relax the unique constraint on email to handle phone-only signups
-- (The existing UNIQUE constraint stays, but NULL emails won't conflict)
