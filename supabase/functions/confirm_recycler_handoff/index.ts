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

        const { pickup_id, recycler_id } = await req.json();

        if (!pickup_id || !recycler_id) {
            throw new Error("pickup_id and recycler_id are required");
        }

        // 1. Update pickup status
        const { error: updateError } = await supabaseClient
            .from("pickups")
            .update({
                status: "HANDED_TO_RECYCLER",
                recycler_id,
                recycled_at: new Date().toISOString()
            })
            .eq("id", pickup_id);

        if (updateError) throw updateError;

        // 2. Trigger impact calculation
        // await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/impact`, {
        //   method: "POST",
        //   headers: { ...corsHeaders, "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
        //   body: JSON.stringify({ pickup_id })
        // });

        return new Response(
            JSON.stringify({ message: "Waste handed over to recycler and confirmed" }),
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
