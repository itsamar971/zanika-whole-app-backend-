const { Client } = require('pg');
require('dotenv').config();

async function testUpdate() {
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
    
    // Get the latest pickup
    const { rows: pickups } = await client.query('SELECT id FROM pickups ORDER BY created_at DESC LIMIT 1');
    if (pickups.length === 0) throw new Error('No pickups found.');
    
    const pickupId = pickups[0].id;
    const agentId = '766141fb-4623-4fa1-a898-1dad0d202772';
    
    console.log(`Updating pickup ${pickupId} to AGENT_ASSIGNED with agent ${agentId}`);
    
    await client.query(`UPDATE pickups SET status = 'AGENT_ASSIGNED', agent_id = '${agentId}' WHERE id = '${pickupId}'`);
    console.log('Update successful via SQL.');

  } catch (err) {
    console.error('SQL Update Failed:', err.message);
  } finally {
    await client.end();
  }
}

testUpdate();
