const { Client } = require('pg');
require('dotenv').config();

async function applyMigration() {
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

    await client.query('ALTER TABLE public.agents ADD COLUMN IF NOT EXISTS phone TEXT');
    await client.query('ALTER TABLE public.recyclers ADD COLUMN IF NOT EXISTS phone TEXT');
    console.log('Migration applied successfully.');

  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    await client.end();
  }
}

applyMigration();
