const supabase = require('../services/supabaseClient');

/**
 * GET /users/me — Get the current authenticated user's profile
 */
exports.getMe = async (req, res) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const { data, error } = await supabase
      .from('users')
      .select('id, name, phone, email, location, role, is_active, created_at')
      .eq('id', userId)
      .single();

    if (error) throw error;
    res.status(200).json({ user: data });
  } catch (error) {
    console.error('[getMe] Error:', error.message);
    res.status(500).json({ error: 'Failed to fetch user profile' });
  }
};

/**
 * GET /users/addresses — Get all saved addresses for a user
 */
exports.getAddresses = async (req, res) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const { data, error } = await supabase
      .from('user_addresses')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    res.status(200).json({ data: data || [] });
  } catch (error) {
    console.error('[getAddresses] Error:', error.message);
    res.status(500).json({ error: 'Failed to fetch addresses' });
  }
};

/**
 * POST /users/addresses — Add a new address for a user
 */
exports.addAddress = async (req, res) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  const { label, address_line, city, pincode, latitude, longitude, is_default } = req.body;
  if (!address_line) return res.status(400).json({ error: 'address_line is required' });

  try {
    // If new address is default, un-default all others first
    if (is_default) {
      await supabase.from('user_addresses').update({ is_default: false }).eq('user_id', userId);
    }

    const { data, error } = await supabase
      .from('user_addresses')
      .insert({ user_id: userId, label: label || 'Home', address_line, city, pincode, latitude, longitude, is_default: is_default || false })
      .select()
      .single();

    if (error) throw error;
    res.status(201).json({ message: 'Address saved', data });
  } catch (error) {
    console.error('[addAddress] Error:', error.message);
    res.status(500).json({ error: 'Failed to save address' });
  }
};

/**
 * DELETE /users/addresses/:id — Remove an address
 */
exports.deleteAddress = async (req, res) => {
  const userId = req.user?.id;
  const { id } = req.params;

  try {
    const { error } = await supabase
      .from('user_addresses')
      .delete()
      .eq('id', id)
      .eq('user_id', userId); // Security: only own addresses

    if (error) throw error;
    res.status(200).json({ message: 'Address deleted' });
  } catch (error) {
    console.error('[deleteAddress] Error:', error.message);
    res.status(500).json({ error: 'Failed to delete address' });
  }
};

/**
 * GET /users/impact — Impact statistics for a user
 */
exports.getImpactStats = async (req, res) => {
  const { user_id } = req.query;
  if (!user_id) return res.status(400).json({ error: 'user_id is required' });

  try {
    const { data: pickups, error } = await supabase
      .from('pickups')
      .select('waste_weight_kg')
      .eq('customer_id', user_id)
      .in('status', ['COLLECTED', 'COMPLETED']);

    if (error) throw error;

    let totalWeight = 0;
    if (pickups && pickups.length > 0) {
      pickups.forEach(p => { totalWeight += p.waste_weight_kg || 0; });
    }

    const totalCo2 = totalWeight > 0 ? totalWeight * 2.3 : 0;
    const totalCredits = totalWeight > 0 ? Math.floor(totalWeight * 100) : 0;

    res.status(200).json({
      data: {
        kgRecycled: parseFloat(totalWeight.toFixed(2)),
        greenCredits: totalCredits,
        co2Saved: parseFloat(totalCo2.toFixed(2))
      }
    });
  } catch (error) {
    console.error('[getImpactStats] Exception:', error.message);
    res.status(500).json({ error: 'Failed to calculate impact stats' });
  }
};
