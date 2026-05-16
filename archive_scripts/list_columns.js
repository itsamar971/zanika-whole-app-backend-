const { Client } = require('pg');
require('dotenv').config();

async function checkSchema() {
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

    const tables = ['agents', 'users', 'pickups', 'zones', 'recyclers', 'user_addresses'];
    for (const table of tables) {
      const res = await client.query(`
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = '${table}'
      `);
      console.log(`[${table}] Columns:`, res.rows.map(r => r.column_name).join(', '));
    }

  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    await client.end();
  }
}

checkSchema();
