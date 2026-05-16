const { Client } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

// postgresql://postgres.tuxfybzambdeeaqjtgkm:4&?z$ZD$JBPq_d6@aws-1-ap-northeast-1.pooler.supabase.com:6543/postgres

async function runMigration() {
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
    console.log('Connected to database.');

    const migrationPath = path.join(__dirname, 'supabase', 'migrations', '20240315000000_missing_tables.sql');
    const sql = fs.readFileSync(migrationPath, 'utf8');

    await client.query(sql);
    console.log('Migration completed successfully.');
  } catch (err) {
    console.error('Migration failed:', err.message);
  } finally {
    await client.end();
  }
}

runMigration();
