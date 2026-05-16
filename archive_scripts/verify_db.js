const supabase = require('./services/supabaseClient');

async function verifyDatabase() {
  const tables = ['users', 'agents', 'pickups', 'pickup_status_logs', 'admin_users', 'waste_categories', 'user_addresses'];
  
  for (const table of tables) {
    const { data, error } = await supabase.from(table).select('*').limit(1);
    if (error) {
      console.error(`Error verifying table ${table}:`, error.message);
    } else {
      console.log(`Table ${table} verified successfully.`);
    }
  }
}

verifyDatabase();
