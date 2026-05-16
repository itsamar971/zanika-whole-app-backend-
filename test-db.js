require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

async function check() {
  const { data, error } = await supabase
    .from('agent_requests')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(1);
    
  console.log("Latest Request: ", data);
  
  // also try to run the SQL to add to publication via RPC if possible
  const { error: rpcErr } = await supabase.rpc('enable_realtime_agent_requests');
}

check();
