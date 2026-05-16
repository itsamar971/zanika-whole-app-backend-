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

        const {
            customer_id,
            address_id,
            address_json,
            waste_categories,
            scheduled_date,
            time_slot,
            agent_instructions
        } = await req.json();

        // 1. Create the pickup record
        const { data: pickup, error: pickupError } = await supabaseClient
            .from("pickups")
            .insert({
                customer_id,
                address_id,
                address_json,
                waste_categories,
                scheduled_date,
                time_slot,
                agent_instructions,
                status: "SCHEDULED"
            })
            .select()
            .single();

        if (pickupError) throw pickupError;

        // 2. Trigger dispatch engine (internal invocation or background)
        // For MVP, we'll just return the pickup and let the frontend or a DB webhook trigger dispatch
        // Or we call the dispatch function here directly

        // In actual Supabase, we would call:
        // await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/dispatch`, {
        //   method: "POST",
        //   headers: { ...corsHeaders, "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
        //   body: JSON.stringify({ pickup_id: pickup.id })
        // });

        return new Response(
            JSON.stringify({
                message: "Pickup scheduled successfully",
                pickup_id: pickup.id,
                status: pickup.status
            }),
            {
                headers: { ...corsHeaders, "Content-Type": "application/json" },
                status: 201,
            }
        );
    } catch (error: any) {
        return new Response(JSON.stringify({ error: error.message }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 400,
        });
    }
});
