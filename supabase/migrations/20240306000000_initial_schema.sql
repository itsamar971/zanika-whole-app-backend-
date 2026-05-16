-- Zanika Initial Schema Migration

-- Enable PostGIS for location handling
CREATE EXTENSION IF NOT EXISTS postgis;

-- 1. ZONES
CREATE TABLE public.zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  boundary_geojson JSONB,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 2. USERS (Profiles extending auth.users)
CREATE TABLE public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'CUSTOMER' CHECK (role IN ('CUSTOMER', 'AGENT', 'ADMIN', 'RECYCLER')),
  subscription_plan TEXT NOT NULL DEFAULT 'NONE',
  green_credits NUMERIC(10,2) DEFAULT 0,
  total_waste_kg NUMERIC(10,3) DEFAULT 0,
  co2_saved_kg NUMERIC(10,3) DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 3. AGENTS
CREATE TABLE public.agents (
  id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  vehicle_type TEXT, -- CYCLE | E_VEHICLE | AUTO | VAN
  assigned_zone UUID REFERENCES public.zones(id),
  city TEXT,
  status TEXT DEFAULT 'OFFLINE' CHECK (status IN ('ONLINE', 'OFFLINE', 'ON_PICKUP')),
  rating NUMERIC(3,2) DEFAULT 0,
  total_pickups INTEGER DEFAULT 0,
  earnings_pending NUMERIC(12,2) DEFAULT 0,
  location GEOGRAPHY(POINT),
  is_verified BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 4. USER ADDRESSES
CREATE TABLE public.user_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  address_line TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  zip_code TEXT NOT NULL,
  location GEOGRAPHY(POINT),
  is_default BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 5. WASTE CATEGORIES
CREATE TABLE public.waste_categories (
  id TEXT PRIMARY KEY, -- e.g. PAPER, PLASTIC, METAL, GLASS, EWASTE, OTHER
  display_name TEXT NOT NULL,
  description TEXT,
  accepted_items TEXT[],
  rejected_items TEXT[],
  co2_factor_kg NUMERIC(6,3) NOT NULL,
  icon_url TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 6. RECYCLERS
CREATE TABLE public.recyclers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  city TEXT,
  location GEOGRAPHY(POINT),
  accepted_categories TEXT[],
  licence_number TEXT,
  licence_expiry DATE,
  is_active BOOLEAN DEFAULT true,
  total_received_kg NUMERIC(12,3) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 7. PICKUPS
CREATE TABLE public.pickups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES public.users(id),
  agent_id UUID REFERENCES public.agents(id),
  recycler_id UUID REFERENCES public.recyclers(id),
  address_id UUID REFERENCES public.user_addresses(id),
  address_json JSONB NOT NULL, -- Snapshot of address at time of order
  waste_categories TEXT[] NOT NULL,
  waste_photo_url TEXT,
  scheduled_date DATE NOT NULL,
  time_slot TEXT NOT NULL, -- MORNING | AFTERNOON | EVENING
  agent_instructions TEXT,
  status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN (
    'SCHEDULED', 'AGENT_ASSIGNED', 'AGENT_EN_ROUTE', 'COLLECTED', 
    'AT_SEGREGATION', 'HANDED_TO_RECYCLER', 'CLOSED', 'CANCELLED', 'FAILED'
  )),
  payment_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (payment_status IN (
    'PENDING', 'PAID', 'SUBSCRIPTION', 'REFUNDED'
  )),
  amount_paid NUMERIC(10,2) DEFAULT 0,
  waste_weight_kg NUMERIC(8,3),
  co2_saved_kg NUMERIC(8,3),
  agent_rating SMALLINT,
  created_at TIMESTAMPTZ DEFAULT now(),
  collected_at TIMESTAMPTZ,
  recycled_at TIMESTAMPTZ
);

-- 8. IMPACT LOGS
CREATE TABLE public.impact_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pickup_id UUID REFERENCES public.pickups(id),
  user_id UUID REFERENCES public.users(id),
  waste_weight_kg NUMERIC(8,3) NOT NULL,
  co2_saved_kg NUMERIC(8,3) NOT NULL,
  material_breakdown JSONB,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 9. PAYMENTS
CREATE TABLE public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL CHECK (type IN ('CUSTOMER_COLLECTION', 'AGENT_PAYOUT', 'REFUND')),
  user_id UUID REFERENCES public.users(id),
  pickup_id UUID REFERENCES public.pickups(id),
  amount NUMERIC(12,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'SUCCESS', 'FAILED', 'REFUNDED')),
  payment_method TEXT, -- UPI | CARD | WALLET | SUBSCRIPTION | CREDITS
  gateway_ref TEXT, -- Razorpay transaction reference
  created_at TIMESTAMPTZ DEFAULT now(),
  settled_at TIMESTAMPTZ
);

-- 10. SUPPORT TICKETS
CREATE TABLE public.support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.users(id),
  pickup_id UUID REFERENCES public.pickups(id),
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'PENDING', 'RESOLVED', 'CLOSED')),
  priority TEXT DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- CREATE INDEXES for performance
CREATE INDEX idx_pickups_customer_id ON public.pickups(customer_id);
CREATE INDEX idx_pickups_agent_id ON public.pickups(agent_id);
CREATE INDEX idx_pickups_status ON public.pickups(status);
CREATE INDEX idx_agents_status ON public.agents(status);
CREATE INDEX idx_agents_assigned_zone ON public.agents(assigned_zone);
CREATE INDEX idx_agents_location ON public.agents USING GIST (location);
CREATE INDEX idx_user_addresses_user_id ON public.user_addresses(user_id);
