/**
 * create_test_users.js
 * Creates test accounts for Customer, Agent, and Admin roles using phone numbers.
 * Run: node create_test_users.js
 */
const { createClient } = require('@supabase/supabase-js');
const { Client } = require('pg');
require('dotenv').config();

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

const DB = {
  user: 'postgres.tuxfybzambdeeaqjtgkm',
  host: 'aws-1-ap-northeast-1.pooler.supabase.com',
  database: 'postgres',
  password: '4&?z$ZD$JBPq_d6',
  port: 6543,
  ssl: { rejectUnauthorized: false }
};

const TEST_USERS = [
  { phone: '+919876543210', name: 'Test Customer', role: 'CUSTOMER' },
  { phone: '+919876543211', name: 'Test Agent',    role: 'AGENT'    },
  { phone: '+919876543212', name: 'Test Admin',    role: 'ADMIN'    },
];

async function main() {
  const pg = new Client(DB);
  await pg.connect();

  console.log('\n========================================');
  console.log('  🔧  ZANIKA — Creating Test Accounts  ');
  console.log('========================================\n');

  const results = [];

  // Fetch a zone to assign agents to
  const { rows: zones } = await pg.query('SELECT id FROM zones LIMIT 1');
  const zoneId = zones[0]?.id || null;

  for (const u of TEST_USERS) {
    process.stdout.write(`Creating ${u.role} (${u.phone})... `);

    // 1. Upsert auth.users via Admin API
    const { data: authData, error: authErr } = await supabase.auth.admin.createUser({
      phone: u.phone,
      phone_confirm: true,         // mark phone as verified immediately
      user_metadata: { name: u.name, role: u.role }
    });

    let uid;
    if (authErr) {
      if (authErr.message.toLowerCase().includes('already')) {
        // user exists — look up id
        const { rows } = await pg.query('SELECT id FROM users WHERE name = $1 LIMIT 1', [u.name]);
        uid = rows[0]?.id;
        process.stdout.write('(already exists) ');
      } else {
        console.error(`\n  ❌ Auth error: ${authErr.message}`);
        continue;
      }
    } else {
      uid = authData.user.id;
      await new Promise(r => setTimeout(r, 800)); // wait for trigger
    }

    if (!uid) {
      console.error(`\n  ❌ Could not determine UID for ${u.phone}`);
      continue;
    }

    // 2. Ensure public.users row exists with correct role
    await pg.query(`
      INSERT INTO users (id, name, email, role)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name
    `, [uid, u.name, `${u.role.toLowerCase()}@zanika.test`, u.role]);

    // 3. Create role-specific table rows
    if (u.role === 'AGENT') {
      await pg.query(`
        INSERT INTO agents (id, name, email, status, vehicle_type, assigned_zone)
        VALUES ($1, $2, $3, 'ONLINE', 'VAN', $4)
        ON CONFLICT (id) DO UPDATE SET status='ONLINE'
      `, [uid, u.name, `${u.role.toLowerCase()}@zanika.test`, zoneId]);
    }
    if (u.role === 'ADMIN') {
      await pg.query(`
        INSERT INTO admin_users (id, can_manage_agents, can_view_analytics)
        VALUES ($1, true, true)
        ON CONFLICT (id) DO NOTHING
      `, [uid]);
    }

    results.push({ Role: u.role, Phone: u.phone, 'OTP Note': 'Use real SMS OTP (Supabase sends it)', UID: uid });
    console.log('✅');
  }

  await pg.end();

  console.log('\n========================================');
  console.log('         📋  Test Credentials          ');
  console.log('========================================');
  console.table(results);

  console.log('\n📱  How to log in (Phone OTP flow):');
  console.log('  Step 1 → POST /auth/send-otp   body: { "phone": "+91XXXXXXXXXX" }');
  console.log('  Step 2 → POST /auth/verify-otp body: { "phone": "+91XXXXXXXXXX", "otp": "XXXXXX" }');
  console.log('\n⚠️  Note: SMS delivery requires a Twilio / SMS provider configured in your');
  console.log('   Supabase Dashboard → Authentication → Phone (SMS provider).\n');
}

main().catch(e => { console.error('\n❌', e.message); process.exit(1); });
