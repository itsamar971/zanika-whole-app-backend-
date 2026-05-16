/**
 * dispatchService.js
 * Core real-time dispatch engine for Zanika waste pickup.
 *
 * Flow:
 *  1. dispatchPickup(pickupId)
 *        → finds nearest 3 ONLINE, available agents via PostGIS RPC
 *        → inserts agent_requests (expires in 20 s)
 *        → sets 20-second timer; if none accept → marks TIMEOUT, calls next batch
 *  2. onAgentAccepted(pickupId) is called by the acceptPickup controller to
 *        cancel any pending timeout for that pickup.
 */

'use strict';

const supabase = require('./supabaseClient');

// In-memory map of pickupId → NodeJS Timeout handle
// For production-scale apps, replace with a persistent queue (e.g. BullMQ).
const dispatchTimers = new Map();

const TIMEOUT_SECONDS = 20;
const BATCH_SIZE = 3;

// ─────────────────────────────────────────────────────────────
// PUBLIC: Start dispatch for a pickup
// ─────────────────────────────────────────────────────────────
async function dispatchPickup(pickupId) {
  console.log(`[DISPATCH] Starting dispatch for pickup: ${pickupId}`);

  // 1. Fetch pickup details (coordinates + status)
  const { data: pickup, error: pickupErr } = await supabase
    .from('pickups')
    .select('id, status, pickup_lat, pickup_lng')
    .eq('id', pickupId)
    .single();

  if (pickupErr || !pickup) {
    console.error(`[DISPATCH] Cannot fetch pickup ${pickupId}:`, pickupErr?.message);
    return;
  }

  if (pickup.status !== 'SEARCHING_AGENT') {
    console.log(`[DISPATCH] Pickup ${pickupId} is no longer searching (status=${pickup.status}). Aborting.`);
    return;
  }

  if (!pickup.pickup_lat || !pickup.pickup_lng) {
    console.warn(`[DISPATCH] Pickup ${pickupId} has no coordinates. Using fallback query (any online agent).`);
  }

  // 2. Get IDs of agents who already received a request for this pickup (exclude them)
  const { data: previousRequests } = await supabase
    .from('agent_requests')
    .select('agent_id')
    .eq('pickup_id', pickupId);

  const alreadyContacted = (previousRequests || []).map((r) => r.agent_id);

  // 3. Find nearest available agents — use RPC if coords available, else plain query
  let candidates = [];

  if (pickup.pickup_lat && pickup.pickup_lng) {
    const { data: agents, error: agentErr } = await supabase
      .rpc('find_nearest_available_agents', {
        p_lat: pickup.pickup_lat,
        p_lng: pickup.pickup_lng,
        p_limit: BATCH_SIZE + alreadyContacted.length,
      });

    if (agentErr) {
      console.error(`[DISPATCH] RPC error:`, agentErr.message);
    } else {
      candidates = (agents || [])
        .filter((a) => !alreadyContacted.includes(a.agent_id))
        .slice(0, BATCH_SIZE)
        .map((a) => ({ agent_id: a.agent_id }));
    }
  }

  // Fallback: if no candidates from RPC (or no coordinates), query ONLINE agents directly
  if (candidates.length === 0) {
    console.log(`[DISPATCH] Falling back to plain ONLINE agent query for pickup ${pickupId}.`);
    let query = supabase
      .from('agents')
      .select('id')
      .eq('status', 'ONLINE')
      .eq('is_busy', false)
      .limit(BATCH_SIZE);

    // Exclude already-contacted agents if any
    if (alreadyContacted.length > 0) {
      query = query.not('id', 'in', `(${alreadyContacted.join(',')})`);
    }

    const { data: onlineAgents, error: onlineErr } = await query;

    if (onlineErr) {
      console.error(`[DISPATCH] Fallback agent query error:`, onlineErr.message);
    } else {
      candidates = (onlineAgents || []).map((a) => ({ agent_id: a.id }));
    }
  }

  if (candidates.length === 0) {
    console.warn(`[DISPATCH] No available agents for pickup ${pickupId}.`);
    await _noAgentsAvailable(pickupId);
    return;
  }

  console.log(`[DISPATCH] Sending request to ${candidates.length} agents for pickup ${pickupId}`);

  // 4. Create agent_request rows (expires_at = now + TIMEOUT_SECONDS)
  const expiresAt = new Date(Date.now() + TIMEOUT_SECONDS * 1000).toISOString();
  const requestRows = candidates.map((a) => ({
    pickup_id: pickupId,
    agent_id: a.agent_id,
    status: 'PENDING',
    expires_at: expiresAt,
  }));

  const { error: insertErr } = await supabase
    .from('agent_requests')
    .insert(requestRows);

  if (insertErr) {
    console.error(`[DISPATCH] Failed to insert agent_requests:`, insertErr.message);
    return;
  }

  // 5. Set 20-second timeout; on expiry → mark TIMEOUT and dispatch next batch
  const timer = setTimeout(async () => {
    dispatchTimers.delete(pickupId);
    await _onBatchTimeout(pickupId);
  }, TIMEOUT_SECONDS * 1000);

  dispatchTimers.set(pickupId, timer);
}

// ─────────────────────────────────────────────────────────────
// PUBLIC: Cancel pending timer when an agent accepts
// ─────────────────────────────────────────────────────────────
function cancelDispatchTimer(pickupId) {
  if (dispatchTimers.has(pickupId)) {
    clearTimeout(dispatchTimers.get(pickupId));
    dispatchTimers.delete(pickupId);
    console.log(`[DISPATCH] Cancelled timer for pickup: ${pickupId}`);
  }
}

// ─────────────────────────────────────────────────────────────
// PRIVATE: Called when 20-second batch window expires
// ─────────────────────────────────────────────────────────────
async function _onBatchTimeout(pickupId) {
  console.log(`[DISPATCH] Timeout expired for pickup ${pickupId}. Checking if already accepted.`);

  // Check if pickup was already assigned
  const { data: pickup } = await supabase
    .from('pickups')
    .select('status')
    .eq('id', pickupId)
    .single();

  if (!pickup || pickup.status !== 'SEARCHING_AGENT') {
    // Already handled (accepted or failed)
    return;
  }

  // Mark all PENDING requests as TIMEOUT
  const { error } = await supabase
    .from('agent_requests')
    .update({ status: 'TIMEOUT' })
    .eq('pickup_id', pickupId)
    .eq('status', 'PENDING');

  if (error) {
    console.error(`[DISPATCH] Failed to mark TIMEOUT:`, error.message);
  }

  // Try next batch
  console.log(`[DISPATCH] Retrying dispatch for pickup ${pickupId}...`);
  await dispatchPickup(pickupId);
}

// ─────────────────────────────────────────────────────────────
// PRIVATE: No agents available at all
// ─────────────────────────────────────────────────────────────
async function _noAgentsAvailable(pickupId) {
  await supabase
    .from('pickups')
    .update({ status: 'FAILED' })
    .eq('id', pickupId);

  console.log(`[DISPATCH] Pickup ${pickupId} marked FAILED — no agents available.`);
}

// ─────────────────────────────────────────────────────────────
// PRIVATE: Mark pickup as failed with a reason
// ─────────────────────────────────────────────────────────────
async function _markPickupFailed(pickupId, reason) {
  console.error(`[DISPATCH] Pickup ${pickupId} FAILED: ${reason}`);
  await supabase
    .from('pickups')
    .update({ status: 'FAILED' })
    .eq('id', pickupId);
}

module.exports = { dispatchPickup, cancelDispatchTimer };
