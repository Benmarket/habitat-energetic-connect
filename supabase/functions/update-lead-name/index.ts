import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { requireAuth } from "../_shared/auth.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const auth = await requireAuth(req, { corsHeaders, requireSuperAdmin: true });
  if (!auth.ok) return auth.response;

  try {
    const { leadId, firstName, lastName } = await req.json();

    if (
      typeof leadId !== "string" ||
      typeof firstName !== "string" ||
      typeof lastName !== "string" ||
      firstName.trim().length === 0 ||
      firstName.length > 100 ||
      lastName.length > 100
    ) {
      return new Response(JSON.stringify({ error: "invalid_input" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Corrections always create a new lead. The original remains immutable,
    // and the existing RPC records copied_from without auto-dispatching the copy.
    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      {
        global: { headers: { Authorization: req.headers.get("Authorization")! } },
        auth: { persistSession: false },
      },
    );
    const { data: newLeadId, error } = await userClient.rpc("create_corrected_lead", {
      p_source: leadId,
      p_changes: {
        first_name: firstName.trim().slice(0, 100),
        last_name: (lastName.trim() || firstName.trim()).slice(0, 100),
      },
    });

    if (error) {
      console.error("[update-lead-name] corrected copy failed");
      return new Response(JSON.stringify({ error: "copy_failed" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ ok: true, leadId: newLeadId }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (_e) {
    return new Response(JSON.stringify({ error: "bad_request" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
