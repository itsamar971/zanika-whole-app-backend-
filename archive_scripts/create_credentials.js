const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const supabaseAdmin = createClient(supabaseUrl, supabaseKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

async function createCredentials() {
  console.log("🚀 Creating test credentials...");

  const usersToCreate = [
    {
      email: 'customer@zanika.com',
      password: 'Password123!',
      name: 'Test Customer',
      role: 'CUSTOMER'
    },
    {
      email: 'agent@zanika.com',
      password: 'Password123!',
      name: 'Test Agent',
      role: 'AGENT'
    },
    {
      email: 'zanikaconnect@gmail.com',
      password: '1234567890',
      name: 'Zanika Admin',
      role: 'ADMIN'
    }
  ];

  const results = [];

  for (const u of usersToCreate) {
    console.log(`Creating ${u.role}...`);
    
    // 1. Create auth user
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: u.email,
      password: u.password,
      email_confirm: true,
      user_metadata: { name: u.name, role: u.role }
    });

    if (authError) {
      if (authError.message.includes('already been registered')) {
        console.log(`User ${u.email} already exists. Fetching existing user...`);
        // We'll proceed with next steps manually if needed, or assume it's set up
      } else {
        console.error(`Failed to create ${u.email}:`, authError.message);
        continue;
      }
    }
    
    // Wait for trigger to fire
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Find user ID (to ensure we have it if it existed)
    let uid;
    if (authData && authData.user) {
        uid = authData.user.id;
    } else {
        const { data: qData } = await supabaseAdmin.from('users').select('id').eq('email', u.email).single();
        if (qData) uid = qData.id;
    }

    if (!uid) {
        console.log(`Could not find UID for ${u.email}`);
        continue;
    }

    // Update role explicitly just in case trigger missed the metadata or something
    await supabaseAdmin.from('users').update({ role: u.role }).eq('id', uid);

    // If agent, create agent record
    if (u.role === 'AGENT') {
      const { data: zones } = await supabaseAdmin.from('zones').select('id').limit(1);
      const zoneId = zones && zones.length > 0 ? zones[0].id : null;
      
      const { error: agentError } = await supabaseAdmin.from('agents').upsert({
        id: uid,
        name: u.name,
        email: u.email,
        status: 'ONLINE',
        vehicle_type: 'VAN',
        assigned_zone: zoneId
      });
      if (agentError) console.error("Agent insert error:", agentError.message);
    }

    // If admin, create admin record
    if (u.role === 'ADMIN') {
      const { error: adminError } = await supabaseAdmin.from('admin_users').upsert({
        id: uid,
        can_manage_agents: true,
        can_view_analytics: true
      });
      if (adminError) console.error("Admin insert error:", adminError.message);
    }

    results.push({
      Role: u.role,
      Email: u.email,
      Password: u.password
    });
  }

  console.log("\n✅ Credentials ready for manual testing:\n");
  console.table(results);
  process.exit(0);
}

createCredentials();
