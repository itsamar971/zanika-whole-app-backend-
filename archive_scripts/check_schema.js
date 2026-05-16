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

    const res = await client.query(`
      SELECT pg_get_constraintdef(oid) 
      FROM pg_constraint 
      WHERE conname = 'pickups_status_check'
    `);
    
    if (res.rows.length > 0) {
      console.log('Constraint Definition:', res.rows[0].pg_get_constraintdef);
    } else {
      console.log('Constraint not found.');
    }

    const tables = ['agents', 'users', 'pickups', 'zones', 'recyclers', 'user_addresses'];
    for (const table of tables) {
      const res = await client.query(`SELECT column_name, data_type FROM information_schema.columns WHERE table_name = '${table}'`);
      console.log(`${table} Columns:`, res.rows.map(r => r.column_name));
    }

    const res3 = await client.query(`
      SELECT
          tc.table_name, 
          kcu.column_name, 
          ccu.table_name AS foreign_table_name,
          ccu.column_name AS foreign_column_name 
      FROM 
          information_schema.table_constraints AS tc 
          JOIN information_schema.key_column_usage AS kcu
            ON tc.constraint_name = kcu.constraint_name
            AND tc.table_schema = kcu.table_schema
          JOIN information_schema.constraint_column_usage AS ccu
            ON ccu.constraint_name = tc.constraint_name
            AND ccu.table_schema = tc.table_schema
      WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_name IN ('agents', 'pickups');
    `);
    console.log('Foreign Keys:', res3.rows);

  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    await client.end();
  }
}

checkSchema();
