# Deployment Guide for Zanika Supabase Backend

Follow these steps to deploy the implemented schema and functions to your live Supabase project.

## 1. Install Supabase CLI
If you haven't already, install the Supabase CLI:
```powershell
npm install supabase --save-dev
```

## 2. Initialize and Login
```powershell
npx supabase init
npx supabase login
```

## 3. Link Project
Link the CLI to your project using your reference ID (`tuxfybzambdeeaqjtgkm`):
```powershell
npx supabase link --project-ref tuxfybzambdeeaqjtgkm
```
*(You will be asked for your database password)*

## 4. Deploy Migrations
Apply the implemented schema and policies to your live database:
```powershell
npx supabase db push
```

## 5. Deploy Edge Functions
Deploy the business logic functions:
```powershell
npx supabase functions deploy create_pickup
npx supabase functions deploy dispatch
npx supabase functions deploy update_agent_location
npx supabase functions deploy mark_pickup_collected
npx supabase functions deploy confirm_recycler_handoff
npx supabase functions deploy impact
```

## 6. Seed Data (Optional)
If you want to populate the `waste_categories` and `zones` tables:
```powershell
# You can run the seed.sql content directly in the Supabase SQL Editor
# or use the CLI if configured correctly.
```

---
**Note:** Ensure you replace `[YOUR-PASSWORD]` in the `.env` file with your actual Supabase database password for the connection string to work.
