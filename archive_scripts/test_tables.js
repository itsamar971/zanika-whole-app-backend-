const supabase = require('./services/supabaseClient'); 
async function run() { 
    const tables = ['zones', 'recyclers', 'agents']; 
    for (const t of tables) { 
        const { data, error } = await supabase.from(t).select('*').limit(1); 
        if (error) console.log(t + ' error: ' + error.message); 
        else console.log(t + ' exists'); 
    } 
    process.exit(0);
} 
run();
