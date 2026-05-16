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

        const { pickup_id, status, weight_kg, photo_url } = await req.json();

        if (!pickup_id || !status) {
            throw new Error("pickup_id and status are required");
        }

        const updateData: any = { status };
        if (weight_kg) updateData.waste_weight_kg = weight_kg;
        if (photo_url) updateData.waste_photo_url = photo_url;

        if (status === "COLLECTED") {
            updateData.collected_at = new Date().toISOString();
        } else if (status === "HANDED_TO_RECYCLER") {
            updateData.recycled_at = new Date().toISOString();
        }

        const { error: updateError } = await supabaseClient
            .from("pickups")
            .update(updateData)
            .eq("id", pickup_id);

        if (updateError) {
            throw new Error(`Error updating pickup: ${updateError.message}`);
        }

        // If collected or recycled, we might want to trigger impact calculation
        if (status === "HANDED_TO_RECYCLER") {
            // Trigger impact calculation (internal call or background task)
            // For now, we'll assume the impact function handles it or we call it here
        }

        return new Response(
            JSON.stringify({ message: `Pickup status updated to ${status}` }),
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
