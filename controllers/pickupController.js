/**
 * pickupController.js
 * Handles pickup creation and status queries.
 * On creation, automatically triggers the dispatch service.
 */

'use strict';

const supabase = require('../services/supabaseClient');
const { dispatchPickup } = require('../services/dispatchService');

// ─── Helpers ────────────────────────────────────────────────
function generateOTP() {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

// ─── Controllers ─────────────────────────────────────────────

/**
 * POST /pickups/create
 * Creates a pickup and immediately triggers agent dispatch.
 */
exports.createPickup = async (req, res) => {
  const {
    customer_id,
    address_id,
    address_json,
    waste_categories,
    scheduled_date,
    time_slot,
    instructions,
  } = req.body;

  // Extract coordinates — prefer explicit fields, fallback to address_json
  let pickup_lat = req.body.pickup_lat ?? address_json?.latitude ?? null;
  let pickup_lng = req.body.pickup_lng ?? address_json?.longitude ?? null;

  if (!customer_id) {
    return res.status(400).json({ error: 'customer_id is required' });
  }

  try {
    const { data, error } = await supabase
      .from('pickups')
      .insert({
        customer_id,
        address_id,
        address_json,
        waste_categories,
        scheduled_date,
        time_slot,
        pickup_lat,
        pickup_lng,
        status: 'SEARCHING_AGENT',
        otp: generateOTP(),
      })
      .select()
      .single();

    if (error) throw error;

    // Trigger dispatch asynchronously (non-blocking)
    setImmediate(() => dispatchPickup(data.id));

    res.status(201).json({ message: 'Pickup created. Searching for nearby agent...', data });
  } catch (error) {
    console.error('[BACKEND ERROR] createPickup:', error.message);
    res.status(500).json({ error: error.message });
  }
};

/**
 * GET /pickups/my?customer_id=xxx
 */
exports.getMyPickups = async (req, res) => {
  const { customer_id } = req.query;
  if (!customer_id) return res.status(400).json({ error: 'customer_id is required' });

  try {
    const { data, error } = await supabase
      .from('pickups')
      .select(
        'id, status, scheduled_date, time_slot, waste_categories, waste_weight_kg, address_json, otp, pickup_lat, pickup_lng, agent:agent_id(id, name, phone, rating, current_lat, current_lng)'
      )
      .eq('customer_id', customer_id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    res.status(200).json({ data: data || [] });
  } catch (error) {
    console.error('[BACKEND ERROR] getMyPickups:', error.message);
    res.status(200).json({ data: [], error: error.message });
  }
};

/**
 * GET /pickups/status/:id
 */
exports.getPickupStatus = async (req, res) => {
  const { id } = req.params;

  try {
    const { data, error } = await supabase
      .from('pickups')
      .select(
        'id, status, scheduled_date, time_slot, waste_categories, waste_weight_kg, address_json, otp, pickup_lat, pickup_lng, agent:agent_id(id, name, phone, rating, vehicle_type, current_lat, current_lng)'
      )
      .eq('id', id)
      .single();

    if (error) throw error;
    res.status(200).json({ data });
  } catch (error) {
    console.error('[BACKEND ERROR] getPickupStatus:', error.message);
    res.status(200).json({ data: null, error: error.message });
  }
};
