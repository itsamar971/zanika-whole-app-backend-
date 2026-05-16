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

        const { agent_id, lat, lng } = await req.json();

        if (!agent_id || lat === undefined || lng === undefined) {
            throw new Error("agent_id, lat, and lng are required");
        }

        // Use PostGIS geography format for location
        const { error: updateError } = await supabaseClient
            .from("agents")
            .update({
                location: `POINT(${lng} ${lat})`, // standard GeoJSON order (lng, lat)
            })
            .eq("id", agent_id);

        if (updateError) {
            throw new Error(`Error updating agent location: ${updateError.message}`);
        }

        return new Response(
            JSON.stringify({ message: "Agent location updated successfully" }),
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
