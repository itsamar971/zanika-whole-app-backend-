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

        const { pickup_id, agent_id, waste_weight_kg, waste_photo_url } = await req.json();

        if (!pickup_id || !agent_id || !waste_weight_kg) {
            throw new Error("pickup_id, agent_id, and waste_weight_kg are required");
        }

        // 1. Update pickup status and weight
        const { error: updateError } = await supabaseClient
            .from("pickups")
            .update({
                status: "COLLECTED",
                waste_weight_kg,
                waste_photo_url,
                collected_at: new Date().toISOString()
            })
            .eq("id", pickup_id)
            .eq("agent_id", agent_id); // Security check

        if (updateError) throw updateError;

        // 2. Set agent back to ONLINE or keep as ON_PICKUP if they have more?
        // For MVP, set back to ONLINE
        await supabaseClient
            .from("agents")
            .update({ status: "ONLINE" })
            .eq("id", agent_id);

        return new Response(
            JSON.stringify({ message: "Pickup marked as collected" }),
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
