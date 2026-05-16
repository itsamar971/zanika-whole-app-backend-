require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

async function checkState() {
  console.log('\n--- Check Latest Pickup ---');
  const { data: pickups } = await supabase.from('pickups').select('id, status, address_json, pickup_lat, pickup_lng').order('created_at', { ascending: false }).limit(2);
  console.dir(pickups, { depth: null });
}

checkState().catch(console.error);
