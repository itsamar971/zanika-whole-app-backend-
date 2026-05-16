import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const { pickup_id } = await req.json();

    if (!pickup_id) {
      throw new Error("pickup_id is required");
    }

    // 1. Get pickup details (including location and zone)
    const { data: pickup, error: pickupError } = await supabaseClient
      .from("pickups")
      .select("*, address_id(location)")
      .eq("id", pickup_id)
      .single();

    if (pickupError || !pickup) {
      throw new Error(`Pickup not found: ${pickupError?.message}`);
    }

    // We assume the zone is already determined or we find it by location
    // For MVP, we use the zone_id if present or search agents in the city
    const pickupLocation = pickup.address_id?.location;

    // 2. Find online agents in the same zone or nearby
    // Using Postgres RPC for proximity search is better
    const { data: agents, error: agentsError } = await supabaseClient
      .from("agents")
      .select("*")
      .eq("status", "ONLINE")
      .eq("is_verified", true);

    if (agentsError) {
      throw new Error(`Error fetching agents: ${agentsError.message}`);
    }

    if (!agents || agents.length === 0) {
      return new Response(JSON.stringify({ message: "No online agents found" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    // 3. Simple sorting by distance (if location is available)
    // In a real scenario, use ST_Distance in a SQL function
    let selectedAgent = agents[0];
    
    // 4. Assign the agent
    const { error: updateError } = await supabaseClient
      .from("pickups")
      .update({
        agent_id: selectedAgent.id,
        status: "AGENT_ASSIGNED",
      })
      .eq("id", pickup_id);

    if (updateError) {
      throw new Error(`Error assigning agent: ${updateError.message}`);
    }

    // 5. Update agent status
    await supabaseClient
      .from("agents")
      .update({ status: "ON_PICKUP" })
      .eq("id", selectedAgent.id);

    return new Response(
      JSON.stringify({ 
        message: "Agent assigned successfully", 
        agent: selectedAgent.name,
        agent_id: selectedAgent.id 
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      }
    );
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 400,
    });
  }
});
