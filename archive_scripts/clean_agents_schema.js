const { Client } = require('pg');
require('dotenv').config();

async function cleanSchema() {
  const client = new Client({
    user: 'postgres.tuxfybzambdeeaqjtgkm',
    host: 'aws-1-ap-northeast-1.pooler.supabase.com',
    database: 'postgres',
    password: '4&?z$ZD$JBPq_d6',
    port: 6543,
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    console.log('Connected.');

    // Drop ID foreign key constraint
    await client.query("ALTER TABLE public.agents DROP CONSTRAINT IF EXISTS agents_id_fkey CASCADE");
    // Drop Email unique constraint or foreign key if any
    await client.query("ALTER TABLE public.agents DROP CONSTRAINT IF EXISTS agents_email_fkey CASCADE");
    await client.query("ALTER TABLE public.agents DROP CONSTRAINT IF EXISTS agents_email_key CASCADE");
    
    // Ensure ID has default
    await client.query("ALTER TABLE public.agents ALTER COLUMN id SET DEFAULT gen_random_uuid()");
    // Ensure email is nullable
    await client.query("ALTER TABLE public.agents ALTER COLUMN email DROP NOT NULL");

    console.log('Schema cleaned for independent Agents.');

  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    await client.end();
  }
}

cleanSchema();
