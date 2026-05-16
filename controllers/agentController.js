/**
 * agentController.js
 * Handles all agent-side dispatch interactions:
 *  - Accept / Reject pickup requests
 *  - Location updates (Supabase Realtime broadcasts automatically)
 *  - Status progression: EN_ROUTE → ARRIVING → COLLECTED → COMPLETED
 *  - Online / Offline toggle
 */

'use strict';

const supabase = require('../services/supabaseClient');
const { cancelDispatchTimer } = require('../services/dispatchService');

// ─── DISPATCH: Toggle Online/Offline ────────────────────────

/**
 * POST /agents/toggle-status
 * Body: { agent_id, status: 'ONLINE' | 'OFFLINE' }
 */
exports.toggleStatus = async (req, res) => {
  const { agent_id, status } = req.body;
  if (!agent_id || !status) return res.status(400).json({ error: 'agent_id and status required' });

  try {
    const { data, error } = await supabase
      .from('agents')
      .update({ status })
      .eq('id', agent_id)
      .select('id, status')
      .single();

    if (error) throw error;
    res.status(200).json({ success: true, agent: data });
  } catch (error) {
    console.error('[toggleStatus] Error:', error.message);
    res.status(500).json({ error: error.message });
  }
};

// ─── DISPATCH: Accept Pickup ─────────────────────────────────

/**
 * POST /agents/accept
 * Body: { pickup_id, agent_id, request_id }
 *
 * Uses an atomic PostgreSQL RPC to prevent race conditions.
 * Only the FIRST agent to accept wins the pickup.
 */
exports.acceptPickup = async (req, res) => {
  const { pickup_id, agent_id, request_id } = req.body;

  if (!pickup_id || !agent_id || !request_id) {
    return res.status(400).json({ error: 'pickup_id, agent_id, and request_id are required' });
  }

  try {
    // Validate the agent_request still PENDING for this agent
    const { data: agentReq, error: reqErr } = await supabase
      .from('agent_requests')
      .select('id, status, expires_at')
      .eq('id', request_id)
      .eq('agent_id', agent_id)
      .eq('pickup_id', pickup_id)
      .single();

    if (reqErr || !agentReq) {
      return res.status(404).json({ error: 'Request not found or does not belong to this agent' });
    }

    if (agentReq.status !== 'PENDING') {
      return res.status(409).json({ error: `Request is already ${agentReq.status}` });
    }

    if (new Date(agentReq.expires_at) < new Date()) {
      return res.status(410).json({ error: 'Request has expired' });
    }

    // Atomic SQL RPC — locks pickup row, prevents double-assignment
    const { data: result, error: rpcErr } = await supabase
      .rpc('accept_pickup_atomic', {
        p_pickup_id: pickup_id,
        p_agent_id: agent_id,
        p_request_id: request_id,
      });

    if (rpcErr) throw rpcErr;

    if (!result?.success) {
      const reason = result?.reason || 'unknown';
      if (reason === 'already_assigned') {
        return res.status(409).json({ error: 'Pickup was already accepted by another agent' });
      }
      return res.status(500).json({ error: `Dispatch failed: ${reason}` });
    }

    // Cancel the pending dispatch timer for this pickup
    cancelDispatchTimer(pickup_id);

    // Fetch updated pickup to return full info
    const { data: pickup } = await supabase
      .from('pickups')
      .select('id, status, agent_id, otp, pickup_lat, pickup_lng, address_json')
      .eq('id', pickup_id)
      .single();

    res.status(200).json({ message: 'Pickup accepted successfully', data: pickup });
  } catch (error) {
    console.error('[BACKEND ERROR] acceptPickup:', error.message);
    res.status(500).json({ error: error.message });
  }
};

// ─── DISPATCH: Reject Pickup ─────────────────────────────────

/**
 * POST /agents/reject
 * Body: { pickup_id, agent_id, request_id }
 */
exports.rejectPickup = async (req, res) => {
  const { pickup_id, agent_id, request_id } = req.body;

  if (!pickup_id || !agent_id || !request_id) {
    return res.status(400).json({ error: 'pickup_id, agent_id, and request_id are required' });
  }

  try {
    const { error } = await supabase
      .from('agent_requests')
      .update({ status: 'REJECTED' })
      .eq('id', request_id)
      .eq('agent_id', agent_id)
      .eq('pickup_id', pickup_id)
      .eq('status', 'PENDING');

    if (error) throw error;

    // Check if ALL current batch agents rejected — if so, trigger next batch immediately
    const { data: pendingRequests } = await supabase
      .from('agent_requests')
      .select('id')
      .eq('pickup_id', pickup_id)
      .eq('status', 'PENDING');

    if (!pendingRequests || pendingRequests.length === 0) {
      console.log(`[DISPATCH] All agents in batch rejected pickup ${pickup_id}. Dispatching next batch.`);
      // Cancel the existing timer and immediately run next batch
      cancelDispatchTimer(pickup_id);
      const { dispatchPickup } = require('../services/dispatchService');
      setImmediate(() => dispatchPickup(pickup_id));
    }

    res.status(200).json({ message: 'Pickup rejected' });
  } catch (error) {
    console.error('[BACKEND ERROR] rejectPickup:', error.message);
    res.status(500).json({ error: error.message });
  }
};

// ─── LOCATION UPDATE ──────────────────────────────────────────

/**
 * POST /agents/location
 * Body: { agent_id, lat, lng }
 *
 * Updates agents.current_lat / current_lng and the PostGIS GEOGRAPHY point.
 * Supabase Realtime broadcasts the row change automatically.
 */
exports.updateLocation = async (req, res) => {
  const { agent_id, lat, lng } = req.body;

  if (!agent_id || lat === undefined || lng === undefined) {
    return res.status(400).json({ error: 'agent_id, lat, and lng are required' });
  }

  try {
    const { error } = await supabase
      .from('agents')
      .update({
        current_lat: lat,
        current_lng: lng,
        // Update PostGIS GEOGRAPHY point (WKT format)
        location: `SRID=4326;POINT(${lng} ${lat})`,
      })
      .eq('id', agent_id);

    if (error) throw error;

    res.status(200).json({ message: 'Location updated' });
  } catch (error) {
    console.error('[BACKEND ERROR] updateLocation:', error.message);
    res.status(500).json({ error: error.message });
  }
};

// ─── ONLINE / OFFLINE TOGGLE ──────────────────────────────────

/**
 * POST /agents/toggle-status
 * Body: { agent_id, status: 'ONLINE' | 'OFFLINE' }
 */
exports.toggleStatus = async (req, res) => {
  const { agent_id, status } = req.body;

  if (!agent_id || !['ONLINE', 'OFFLINE'].includes(status)) {
    return res.status(400).json({ error: "agent_id and status ('ONLINE' or 'OFFLINE') are required" });
  }

  try {
    const updatePayload = { status };
    // When going offline, clear busy flag too
    if (status === 'OFFLINE') {
      updatePayload.is_busy = false;
    }

    const { error } = await supabase
      .from('agents')
      .update(updatePayload)
      .eq('id', agent_id);

    if (error) throw error;

    res.status(200).json({ message: `Agent is now ${status}` });
  } catch (error) {
    console.error('[BACKEND ERROR] toggleStatus:', error.message);
    res.status(500).json({ error: error.message });
  }
};

// ─── PICKUP STATUS PROGRESSION ────────────────────────────────

/**
 * POST /agents/update-status
 * Body: { pickup_id, agent_id, status }
 * Valid transitions: EN_ROUTE → ARRIVING → COLLECTED → COMPLETED
 */
exports.updatePickupStatus = async (req, res) => {
  const { pickup_id, agent_id, status } = req.body;

  const VALID_STATUSES = ['EN_ROUTE', 'ARRIVING', 'COLLECTED', 'COMPLETED'];

  if (!pickup_id || !agent_id || !VALID_STATUSES.includes(status)) {
    return res.status(400).json({
      error: `pickup_id, agent_id, and a valid status (${VALID_STATUSES.join(', ')}) are required`,
    });
  }

  try {
    const updatePayload = { status };
    if (status === 'COLLECTED') {
      updatePayload.collected_at = new Date().toISOString();
    }

    const { data, error } = await supabase
      .from('pickups')
      .update(updatePayload)
      .eq('id', pickup_id)
      .eq('agent_id', agent_id)
      .select()
      .single();

    if (error) throw error;

    // On COMPLETED → free up agent
    if (status === 'COMPLETED') {
      const { error: agentErr } = await supabase
        .from('agents')
        .update({ is_busy: false })
        .eq('id', agent_id);

      if (agentErr) {
        console.error('[BACKEND WARN] Could not reset agent is_busy:', agentErr.message);
      }

      // Credit total_pickups counter
      await supabase.rpc('increment_agent_pickups', { p_agent_id: agent_id }).catch(() => {});
    }

    res.status(200).json({ message: `Pickup status updated to ${status}`, data });
  } catch (error) {
    console.error('[BACKEND ERROR] updatePickupStatus:', error.message);
    res.status(500).json({ error: error.message });
  }
};

// ─── LEGACY / EXISTING ENDPOINTS (kept for backward compat) ──

exports.getAvailablePickups = async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('pickups')
      .select('id, scheduled_date, time_slot, waste_categories, address_json, customer:customer_id(name)')
      .eq('status', 'SEARCHING_AGENT')
      .is('agent_id', null);

    if (error) throw error;
    res.status(200).json({ data: data || [] });
  } catch (error) {
    console.error('[BACKEND ERROR] getAvailablePickups:', error.message);
    res.status(200).json({ data: [], error: error.message });
  }
};

exports.startNavigation = async (req, res) => {
  const { pickup_id, agent_id } = req.body;
  try {
    const { error } = await supabase
      .from('pickups')
      .update({ status: 'EN_ROUTE' })
      .eq('id', pickup_id)
      .eq('agent_id', agent_id);

    if (error) throw error;
    res.status(200).json({ message: 'Navigation started' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.confirmArrival = async (req, res) => {
  const { pickup_id, agent_id } = req.body;
  try {
    const { error } = await supabase
      .from('pickups')
      .update({ status: 'ARRIVING' })
      .eq('id', pickup_id)
      .eq('agent_id', agent_id);

    if (error) throw error;
    res.status(200).json({ message: 'Arrival confirmed' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.verifyOTP = async (req, res) => {
  const { pickup_id, agent_id, otp } = req.body;
  try {
    const { data: pickup, error: fetchErr } = await supabase
      .from('pickups')
      .select('otp')
      .eq('id', pickup_id)
      .single();

    if (fetchErr || !pickup) throw fetchErr || new Error('Pickup not found');

    if (pickup.otp !== String(otp)) {
      return res.status(401).json({ error: 'Invalid OTP' });
    }

    const { error } = await supabase
      .from('pickups')
      .update({ status: 'COLLECTED', collected_at: new Date().toISOString() })
      .eq('id', pickup_id)
      .eq('agent_id', agent_id);

    if (error) throw error;
    res.status(200).json({ message: 'OTP verified. Waste collected.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.completePickup = async (req, res) => {
  const { pickup_id, agent_id, waste_weight_kg } = req.body;
  try {
    const { error } = await supabase
      .from('pickups')
      .update({ status: 'COMPLETED', waste_weight_kg })
      .eq('id', pickup_id)
      .eq('agent_id', agent_id);

    if (error) throw error;

    // Free agent
    await supabase.from('agents').update({ is_busy: false }).eq('id', agent_id);

    res.status(200).json({ message: 'Pickup completed' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getEarnings = async (req, res) => {
  const { agent_id } = req.query;
  if (!agent_id) return res.status(400).json({ error: 'agent_id is required' });

  try {
    const { data, error } = await supabase
      .from('pickups')
      .select('id, waste_weight_kg, waste_categories, updated_at')
      .eq('agent_id', agent_id)
      .in('status', ['COMPLETED', 'CLOSED'])
      .order('updated_at', { ascending: false })
      .limit(20);

    if (error) throw error;

    const pickups = data || [];
    const totalEarnings = pickups.reduce((sum, p) => sum + (Number(p.waste_weight_kg || 0) * 5), 0);

    const breakdown = pickups.map((p) => ({
      id: p.id.split('-')[0].toUpperCase(),
      title: `Pickup #${p.id.split('-')[0].toUpperCase()}`,
      amount: Number(p.waste_weight_kg || 0) * 5,
      time: new Date(p.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      category: Array.isArray(p.waste_categories)
        ? p.waste_categories.join(', ')
        : 'Mixed Waste',
    }));

    res.status(200).json({
      data: { totalEarnings, completedCount: pickups.length, weekly: totalEarnings * 3, breakdown },
    });
  } catch (error) {
    console.error('[BACKEND ERROR] getEarnings:', error.message);
    res.status(200).json({ data: { totalEarnings: 0, completedCount: 0 }, error: error.message });
  }
};

exports.updateProfile = async (req, res) => {
  const { agent_id, name, zone_id, vehicle_type } = req.body;
  if (!agent_id) return res.status(400).json({ error: 'agent_id is required' });

  try {
    if (name) {
      await supabase.from('users').update({ name }).eq('id', agent_id);
      await supabase.from('agents').update({ name }).eq('id', agent_id);
    }

    const agentPayload = {};
    if (zone_id !== undefined) agentPayload.zone_id = zone_id;
    if (vehicle_type !== undefined) agentPayload.vehicle_type = vehicle_type;

    if (Object.keys(agentPayload).length > 0) {
      const { error: agentError } = await supabase.from('agents').update(agentPayload).eq('id', agent_id);
      if (agentError) throw agentError;
    }

    res.status(200).json({ success: true, message: 'Agent Profile updated successfully!' });
  } catch (error) {
    console.error('[BACKEND ERROR] updateProfile:', error.message);
    res.status(500).json({ error: error.message });
  }
};
