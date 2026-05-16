require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

async function checkState() {
  console.log('--- 1. Check Agents ---');
  const { data: agents } = await supabase.from('agents').select('id, name, status, is_busy').limit(5);
  console.log(agents);

  console.log('\n--- 2. Check Recent Pickups ---');
  const { data: pickups } = await supabase.from('pickups').select('id, status, agent_id, created_at').order('created_at', { ascending: false }).limit(3);
  console.log(pickups);

  console.log('\n--- 3. Check Recent Agent Requests ---');
  const { data: requests } = await supabase.from('agent_requests').select('id, pickup_id, agent_id, status, created_at, expires_at').order('created_at', { ascending: false }).limit(5);
  console.log(requests);
}

checkState().catch(console.error);
