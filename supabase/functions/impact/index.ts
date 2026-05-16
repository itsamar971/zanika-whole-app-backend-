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

        // 1. Get pickup details
        const { data: pickup, error: pickupError } = await supabaseClient
            .from("pickups")
            .select("*, customer_id(*)")
            .eq("id", pickup_id)
            .single();

        if (pickupError || !pickup) {
            throw new Error(`Pickup not found: ${pickupError?.message}`);
        }

        if (!pickup.waste_weight_kg || !pickup.waste_categories) {
            throw new Error("Pickup must have weight and categories for impact calculation");
        }

        // 2. Calculate CO2 based on categories
        // For MVP, we'll use an average or the first category's factor
        const { data: categories, error: catError } = await supabaseClient
            .from("waste_categories")
            .select("*")
            .in("id", pickup.waste_categories);

        if (catError) throw catError;

        let totalCo2Saved = 0;
        // Assuming weight is distributed equally for simplicity or we have a more complex model
        const weightPerCategory = pickup.waste_weight_kg / categories.length;

        for (const cat of categories) {
            totalCo2Saved += weightPerCategory * Number(cat.co2_factor_kg);
        }

        // 3. Update pickup impact
        await supabaseClient
            .from("pickups")
            .update({ co2_saved_kg: totalCo2Saved })
            .eq("id", pickup_id);

        // 4. Update user cumulative metrics
        const user = pickup.customer_id;
        const newTotalWaste = (Number(user.total_waste_kg) || 0) + Number(pickup.waste_weight_kg);
        const newTotalCo2 = (Number(user.co2_saved_kg) || 0) + totalCo2Saved;

        await supabaseClient
            .from("users")
            .update({
                total_waste_kg: newTotalWaste,
                co2_saved_kg: newTotalCo2,
            })
            .eq("id", user.id);

        // 5. Log impact
        await supabaseClient
            .from("impact_logs")
            .insert({
                pickup_id: pickup_id,
                user_id: user.id,
                waste_weight_kg: pickup.waste_weight_kg,
                co2_saved_kg: totalCo2Saved,
            });

        return new Response(
            JSON.stringify({
                message: "Impact calculated and metrics updated",
                co2_saved: totalCo2Saved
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
