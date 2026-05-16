const supabase = require('../services/supabaseClient');
const NodeCache = require('node-cache');
const cache = new NodeCache({ stdTTL: 30, checkperiod: 60 }); // 30s TTL for analytics/lists

const flushCache = (pattern) => {
  const keys = cache.keys();
  if (!pattern) {
    cache.flushAll();
    console.log('[CACHE] Flushed all keys');
    return;
  }
  const filtered = keys.filter(k => k.startsWith(pattern));
  cache.del(filtered);
  console.log(`[CACHE] Flushed keys starting with: ${pattern}`);
};

exports.getAgents = async (req, res) => {
  const { status, limit = 15, page = 0, sort = 'name' } = req.query;
  const cacheKey = `agents_${status || 'all'}_${limit}_${page}_${sort}`;
  const cachedData = cache.get(cacheKey);
  if (cachedData) return res.status(200).json({ data: cachedData });

  try {
    let query = supabase
      .from('agents')
      .select('id, name, email, vehicle_type, status, rating, total_pickups, assigned_zone, phone, created_at, current_lat, current_lng, zone:assigned_zone(id, name, city)');
    
    if (status) query = query.eq('status', status);
    
    const sortField = ['name', 'rating', 'total_pickups'].includes(sort) ? sort : 'name';
    query = query.order(sortField, { ascending: true })
                 .range(page * limit, (page + 1) * limit - 1);

    const { data, error } = await query;
    if (error) throw error;

    // Manual join for User status since we decoupled the tables
    let agentsWithUserStatus = data || [];
    if (agentsWithUserStatus.length > 0) {
      const agentIds = agentsWithUserStatus.map(a => a.id);
      const { data: usersData } = await supabase
        .from('users')
        .select('id, is_active')
        .in('id', agentIds);
      
      const userMap = (usersData || []).reduce((acc, u) => {
        acc[u.id] = u;
        return acc;
      }, {});

      agentsWithUserStatus = agentsWithUserStatus.map(agent => ({
        ...agent,
        user: userMap[agent.id] || null
      }));
    }

    const mappedData = agentsWithUserStatus.map(agent => ({
      ...agent,
      full_name: agent.name || 'Unknown Agent',
      phone: agent.phone || null,
      rating: Number(agent.rating) || 0,
      total_pickups: agent.total_pickups || 0,
      last_active: agent.created_at,
      status: agent.user?.is_active === false ? 'SUSPENDED' : agent.status
    }));

    cache.set(cacheKey, mappedData, 5);
    res.status(200).json({ data: mappedData });
  } catch (error) {
    console.error('[BACKEND ERROR] getAgents:', error.message);
    res.status(200).json({ data: [], error: error.message });
  }
};

exports.getUsers = async (req, res) => {
  const { limit = 15, page = 0 } = req.query;
  const cacheKey = `users_customers_${limit}_${page}`;
  const cachedData = cache.get(cacheKey);
  if (cachedData) return res.status(200).json({ data: cachedData });

  try {
    const { data, error } = await supabase
      .from('users')
      .select('id, name, email, total_waste_kg, is_active')
      .eq('role', 'CUSTOMER')
      .order('created_at', { ascending: false })
      .range(page * limit, (page + 1) * limit - 1);
    
    if (error) throw error;

    const mappedData = (data || []).map(user => ({
      ...user,
      full_name: user.name || 'Unknown User',
      total_pickups: 0,
      total_waste_recycled: user.total_waste_kg || 0,
      status: user.is_active ? 'ACTIVE' : 'SUSPENDED'
    }));

    cache.set(cacheKey, mappedData);
    res.status(200).json({ data: mappedData });
  } catch (error) {
    console.error('[BACKEND ERROR] getUsers:', error.message);
    res.status(200).json({ data: [], error: error.message });
  }
};

exports.getAllPickups = async (req, res) => {
  const { status, limit = 15, page = 0 } = req.query;
  const cacheKey = `pickups_${status || 'all'}_${limit}_${page}`;
  const cachedData = cache.get(cacheKey);
  if (cachedData) return res.status(200).json({ data: cachedData });

  try {
    let query = supabase
      .from('pickups')
      .select('id, status, scheduled_date, time_slot, waste_categories, waste_weight_kg, address_json, pickup_lat, pickup_lng, customer:customer_id(id, name, email), agent:agent_id(id, name, vehicle_type), zone_data:address_id(id, city, address_line)'); 
    
    if (status) query = query.eq('status', status);

    query = query.order('created_at', { ascending: false })
                 .range(page * limit, (page + 1) * limit - 1);

    const { data, error } = await query;
    if (error) throw error;

    const mappedData = (data || []).map(p => ({
      ...p,
      customer: p.customer ? { ...p.customer, full_name: p.customer.name } : null,
      agent: p.agent ? { ...p.agent, full_name: p.agent.name } : null,
      scheduled_time: p.scheduled_date ? `${p.scheduled_date} ${p.time_slot || ''}` : p.created_at,
      address: p.address_json?.address || (p.zone_data ? `${p.zone_data.address_line}, ${p.zone_data.city}` : 'N/A'),
      zone: p.zone_data
    }));

    cache.set(cacheKey, mappedData, 5);
    res.status(200).json({ data: mappedData });
  } catch (error) {
    console.error('[BACKEND ERROR] getAllPickups:', error.message);
    res.status(200).json({ data: [], error: error.message });
  }
};

exports.getAnalytics = async (req, res) => {
  const cacheKey = 'analytics_summary';
  const cachedData = cache.get(cacheKey);
  if (cachedData) return res.status(200).json({ data: cachedData });

  try {
    // Fetch all needed stats in parallel for speed
    const [pickupsRes, agentsRes] = await Promise.all([
      supabase.from('pickups').select('status, waste_weight_kg, waste_categories, created_at'),
      supabase.from('agents').select('status')
    ]);
    
    if (pickupsRes.error) throw pickupsRes.error;
    if (agentsRes.error) throw agentsRes.error;

    const pickups = pickupsRes.data || [];
    const agents = agentsRes.data || [];

    // Trend calculation (last 14 days)
    const trend = Array.from({ length: 14 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (13 - i));
      const dateStr = d.toISOString().split('T')[0];
      const dayPickups = pickups.filter(p => p.created_at && p.created_at.startsWith(dateStr));
      return {
        date: d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }),
        completed: dayPickups.filter(p => ['COMPLETED', 'CLOSED'].includes(p.status)).length,
        scheduled: dayPickups.filter(p => ['SCHEDULED', 'AGENT_ASSIGNED', 'PENDING'].includes(p.status)).length,
      };
    });

    const totalWaste = pickups.reduce((sum, p) => sum + (Number(p.waste_weight_kg) || 0), 0);
    
    // Real Waste Split calculation
    const categoryTotals = { Paper: 0, Plastic: 0, Metal: 0, Glass: 0, 'E-Waste': 0 };
    pickups.forEach(p => {
      const weight = Number(p.waste_weight_kg) || 0;
      if (!p.waste_categories) return;
      
      // Handle different possible formats for waste_categories (string, array, or object)
      let cats = [];
      try {
        cats = typeof p.waste_categories === 'string' ? JSON.parse(p.waste_categories) : p.waste_categories;
      } catch (e) {
        cats = [p.waste_categories];
      }
      
      if (Array.isArray(cats)) {
        cats.forEach(c => {
          const catName = c.charAt(0).toUpperCase() + c.slice(1).toLowerCase();
          if (categoryTotals.hasOwnProperty(catName)) {
            categoryTotals[catName] += weight / cats.length; // distribute weight
          }
        });
      }
    });

    const wasteSplit = Object.entries(categoryTotals).map(([name, value]) => ({ 
      name, 
      value: Math.round(value)
    }));

    const stats = {
      totalPickups: pickups.length,
      completedPickups: pickups.filter(p => ['COMPLETED', 'CLOSED'].includes(p.status)).length,
      activeAgents: agents.filter(a => ['ONLINE', 'ACTIVE'].includes(a.status)).length,
      pendingPickups: pickups.filter(p => ['SCHEDULED', 'AGENT_ASSIGNED', 'PENDING'].includes(p.status)).length,
      totalWaste: Math.round(totalWaste),
      totalRecycled: Math.round(totalWaste * 0.85),
      totalCO2: Math.round(totalWaste * 2.1),
      treesSaved: Math.round(totalWaste / 45),
      trend,
      wasteSplit
    };

    cache.set(cacheKey, stats, 20); // 20s cache for analytics to achieve < 150ms performance target
    res.status(200).json({ data: stats });
  } catch (error) {
    console.error('[BACKEND ERROR] getAnalytics:', error.message);
    res.status(200).json({ data: null, error: error.message });
  }
};

exports.createAgent = async (req, res) => {
  let { name, email, phone, vehicle_type } = req.body;

  // Normalize phone number to include +91 prefix automatically
  // (The Agent App strictly enforces +91 at the OTP gateway)
  if (phone && !phone.startsWith('+')) {
      phone = `+91${phone}`;
  }

  try {
    const crypto = require('crypto');
    
    // 1. Create User in auth.users using Admin API
    // This will trigger public.handle_new_user() to insert into public.users
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: email,
      phone: phone, // explicitly link the phone for SMS OTP!
      password: crypto.randomBytes(16).toString('hex'), // Secure random password
      email_confirm: true,
      phone_confirm: true,
      user_metadata: { name, role: 'AGENT' }
    });

    if (authError) {
        // If user already exists, we might still want to create the agent record if it's missing
        if (authError.status === 422 && authError.message.includes('already registered')) {
            console.log('[BACKEND INFO] User already exists in auth.users, checking for agent record');
            // Try to find the existing user
            const { data: existingUser } = await supabase
                .from('users')
                .select('id')
                .eq('email', email)
                .single();
            
            if (existingUser) {
                // Check if agent already exists
                const { data: existingAgent } = await supabase
                    .from('agents')
                    .select('id')
                    .eq('id', existingUser.id)
                    .single();
                
                if (existingAgent) {
                    return res.status(400).json({ error: 'Agent with this email already exists' });
                }
                
                // Create agent record for existing user
                const { data: agentData, error: agentError } = await supabase
                    .from('agents')
                    .insert({ 
                        id: existingUser.id,
                        name, 
                        email,
                        phone, 
                        vehicle_type, 
                        status: 'OFFLINE' 
                    })
                    .select()
                    .single();
                if (agentError) throw agentError;
                
                flushCache('agents');
                return res.status(201).json({ message: 'Agent created for existing user', data: agentData });
            }
        }
        throw authError;
    }

    const userId = authData.user.id;

    // FORCE SYNC: Explicitly bridge the phone number into the public format so `sendOTP` explicitly finds it!
    const { error: phoneSyncError } = await supabase.from('users').update({ phone }).eq('id', userId);
    if (phoneSyncError) {
        console.warn('[BACKEND WARNING] Could not manually sync phone into users table:', phoneSyncError.message);
    }

    // 2. Create Agent linked to User
    // Use a small delay or retry to ensure trigger has completed (usually instant)
    const { data: agentData, error: agentError } = await supabase
      .from('agents')
      .insert({ 
        id: userId,
        name, 
        email,
        phone, 
        vehicle_type, 
        status: 'OFFLINE' 
      })
      .select()
      .single();

    if (agentError) {
        // If trigger was slow, handle_new_user might not have finished. 
        // But with SERVICE_ROLE, we can usually bypass or wait.
        console.error('[BACKEND ERROR] agent creation failed:', agentError.message);
        throw agentError;
    }

    flushCache('agents');
    flushCache('analytics');
    res.status(201).json({ message: 'Agent created successfully', data: agentData });
  } catch (error) {
    console.error('[BACKEND ERROR] createAgent:', error.message, error.code, error.details);
    res.status(500).json({ error: error.message || 'Failed to create agent' });
  }
};

exports.blockUser = async (req, res) => {
  const { user_id } = req.body;
  try {
    const { error } = await supabase
      .from('users')
      .update({ is_active: false })
      .eq('id', user_id);

    if (error) throw error;
    flushCache('users');
    flushCache('agents');
    flushCache('analytics');
    res.status(200).json({ message: 'User blocked successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.updatePickupStatus = async (req, res) => {
  const { pickupId, status } = req.body;
  try {
    const { data, error } = await supabase
      .from('pickups')
      .update({ status })
      .eq('id', pickupId)
      .select()
      .single();
    if (error) throw error;
    flushCache('pickups');
    flushCache('analytics');
    res.status(200).json({ data });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.assignAgent = async (req, res) => {
  const { pickupId, agentId } = req.body;
  try {
    const { data, error } = await supabase
      .from('pickups')
      .update({ agent_id: agentId, status: 'AGENT_ASSIGNED' }) // Fixed status to match schema/logic
      .eq('id', pickupId)
      .select()
      .single();
    if (error) throw error;
    flushCache('pickups');
    flushCache('analytics');
    res.status(200).json({ data });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getZones = async (req, res) => {
  const cachedData = cache.get('zones_list');
  if (cachedData) return res.status(200).json({ data: cachedData });

  try {
    const { data, error } = await supabase
      .from('zones')
      .select('id, name, city, is_active')
      .order('name');
    
    if (error) throw error;
    
    const result = data || [];
    cache.set('zones_list', result, 300);
    res.status(200).json({ data: result });
  } catch (error) {
    console.error('[BACKEND ERROR] getZones:', error.message);
    res.status(200).json({ data: [], error: error.message });
  }
};

exports.getRecyclers = async (req, res) => {
  const cacheKey = 'recyclers_list';
  const cachedData = cache.get(cacheKey);
  if (cachedData) return res.status(200).json({ data: cachedData });

  try {
    const { data, error } = await supabase
      .from('recyclers')
      .select('id, name, city, address, phone, is_active, accepted_categories, total_received_kg')
      .order('name');
    
    if (error) throw error;
    
    const mappedData = (data || []).map(r => ({
      ...r,
      contact_phone: r.phone || 'N/A',
      address: r.address || r.city || 'N/A',
      accepted_categories: r.accepted_categories || [],
      total_waste_received: Number(r.total_received_kg) || 0,
      status: r.is_active ? 'ACTIVE' : 'INACTIVE'
    }));

    cache.set(cacheKey, mappedData, 300);
    res.status(200).json({ data: mappedData });
  } catch (error) {
    console.error('[BACKEND ERROR] getRecyclers:', error.message);
    res.status(200).json({ data: [], error: error.message });
  }
};

exports.updateAgentStatus = async (req, res) => {
  const { id, status } = req.body;
  try {
    let result;
    if (status === 'ACTIVE' || status === 'SUSPENDED') {
      const { data, error } = await supabase.from('users').update({ is_active: status === 'ACTIVE' }).eq('id', id).select().single();
      if (error) throw error;
      result = data;
    } else {
      const { data, error } = await supabase.from('agents').update({ status }).eq('id', id).select().single();
      if (error) throw error;
      result = data;
    }
    flushCache('agents');
    flushCache('analytics');
    res.status(200).json({ data: result });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.reassignAgentZone = async (req, res) => {
  const { agentId, zoneId } = req.body;
  try {
    const { data, error } = await supabase.from('agents').update({ assigned_zone: zoneId }).eq('id', agentId).select().single(); // Fixed column: assigned_zone
    if (error) throw error;
    flushCache('agents');
    res.status(200).json({ data });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.updateUserStatus = async (req, res) => {
  const { id, status } = req.body;
  try {
    const is_active = status === 'ACTIVE';
    const { data, error } = await supabase.from('users').update({ is_active }).eq('id', id).select().single();
    if (error) throw error;
    flushCache('users');
    flushCache('agents'); // In case agent is linked to this user
    flushCache('analytics');
    res.status(200).json({ data: { ...data, status: data.is_active ? 'ACTIVE' : 'SUSPENDED' } });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.deleteRecord = (table) => async (req, res) => {
  const { id } = req.params;
  try {
    const { error } = await supabase.from(table).delete().eq('id', id);
    if (error) {
        if (error.code === '23503') {
            return res.status(400).json({ 
                error: `Cannot delete this ${table.slice(0, -1)} because it is currently in use by other records.` 
            });
        }
        throw error;
    }
    flushCache(); // Flush everything on delete for safety
    res.status(200).json({ message: 'Deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.createRecycler = async (req, res) => {
  const { name, phone, city, address, accepted_categories } = req.body;
  try {
    // Try full insert first
    const { data, error } = await supabase
      .from('recyclers')
      .insert({ name, phone, city, address, accepted_categories, is_active: true })
      .select()
      .single();

    if (error) {
      // If address column is missing (code 42703 in Postgres), try without it
      if (error.code === '42703' || error.message.includes('address')) {
        console.warn('[BACKEND WARNING] Missing address column in recyclers table, falling back to city.');
        const { data: secondData, error: secondError } = await supabase
            .from('recyclers')
            .insert({ name, phone, city, accepted_categories, is_active: true })
            .select()
            .single();
        if (secondError) throw secondError;
        
        flushCache('recyclers');
        flushCache('analytics');
        return res.status(201).json({ 
            message: 'Recycler created successfully (fallback mode: address ignored)', 
            data: { ...secondData, address: secondData.city } 
        });
      }
      throw error;
    }

    flushCache('recyclers');
    flushCache('analytics');
    res.status(201).json({ message: 'Recycler created successfully', data });
  } catch (error) {
    console.error('[BACKEND ERROR] createRecycler:', error.message, error.code, error.details);
    res.status(500).json({ error: error.message || 'Failed to create recycler' });
  }
};

exports.createZone = async (req, res) => {
  const { name, city } = req.body;
  try {
    const { data, error } = await supabase
      .from('zones')
      .insert({ name, city, is_active: true })
      .select()
      .single();

    if (error) throw error;
    flushCache('zones');
    res.status(201).json({ message: 'Zone created successfully', data });
  } catch (error) {
    console.error('[BACKEND ERROR] createZone:', error.message, error.code, error.details);
    res.status(500).json({ error: error.message || 'Failed to create zone' });
  }
};



