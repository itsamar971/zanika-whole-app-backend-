const { Client } = require('pg');
require('dotenv').config();

async function enableRealtime() {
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

    // Enable realtime for pickups table
    // Note: Replicating what the UI does - adding to the supabase_realtime publication
    await client.query("ALTER PUBLICATION supabase_realtime ADD TABLE pickups;");
    console.log('Realtime enabled for pickups table.');
  } catch (err) {
    if (err.message.includes('already exists')) {
      console.log('Realtime already enabled for pickups table.');
    } else {
      console.error('Failed to enable realtime:', err.message);
    }
  } finally {
    await client.end();
  }
}

enableRealtime();
