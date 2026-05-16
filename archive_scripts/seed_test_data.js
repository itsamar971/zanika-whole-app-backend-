const { Client } = require('pg');
require('dotenv').config();

async function seedTestData() {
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

    const zoneId = 'd9b5178e-cd82-4f21-bd58-e156fa1d9ee5';
    await client.query(`INSERT INTO zones (id, name, city) VALUES ('${zoneId}', 'Test Zone', 'Test City') ON CONFLICT (id) DO NOTHING;`);

    const { rows: users } = await client.query('SELECT id FROM users LIMIT 2');
    if (users.length < 1) throw new Error('Need at least 1 user in DB to seed test roles.');
    
    const customerId = users[0].id;
    const agentId = users[1] ? users[1].id : users[0].id; // Fallback to same if only one

    await client.query(`UPDATE users SET role = 'CUSTOMER' WHERE id = '${customerId}'`);
    console.log('User 1 set to CUSTOMER:', customerId);

    await client.query(`
      INSERT INTO agents (id, name, email, status, assigned_zone)
      VALUES ('${agentId}', 'Test Agent', 'agent@test.com', 'ONLINE', '${zoneId}')
      ON CONFLICT (id) DO UPDATE SET status = 'ONLINE';
    `);
    
    if (agentId !== customerId) {
      await client.query(`UPDATE users SET role = 'AGENT' WHERE id = '${agentId}'`);
      console.log('User 2 set to AGENT:', agentId);
    } else {
      console.log('Only one user found, using as both Customer and Agent (Role set to AGENT might conflict with Customer search)');
      // In case of only one user, let's keep them as CUSTOMER but still in agents table
      await client.query(`UPDATE users SET role = 'CUSTOMER' WHERE id = '${customerId}'`);
    }

    console.log('Test data seeded successfully.');
  } catch (err) {
    console.error('Seeding failed:', err.message);
  } finally {
    await client.end();
  }
}

seedTestData();
