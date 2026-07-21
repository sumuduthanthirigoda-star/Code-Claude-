// Stores a store connection's access token/API key. This is the only write
// path into `integration_secrets` — the table has RLS enabled with no
// client policies, so this function (using the service_role key) is the
// sole way credentials get persisted.
//
// For Shopify: generate an Admin API access token via a custom app
// (Settings -> Apps -> Develop apps) and pass it as accessToken.
// For WooCommerce: pass the Consumer Key as apiKey and Consumer Secret as
// accessToken (REST API uses HTTP Basic auth with those two values).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, handleOptions } from '../_shared/cors.ts';

interface RequestBody {
  connectionId: string;
  accessToken: string;
  apiKey?: string;
}

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  try {
    const { connectionId, accessToken, apiKey }: RequestBody = await req.json();
    if (!connectionId || !accessToken) {
      throw new Error('connectionId and accessToken are required');
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const userClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization')! } },
    });
    const serviceClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    const { data: { user } } = await userClient.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    // RLS scopes this to workspaces the caller belongs to.
    const { data: connection, error: connectionError } = await userClient
      .from('store_connections')
      .select('id, workspace_id')
      .eq('id', connectionId)
      .single();
    if (connectionError || !connection) {
      throw new Error(connectionError?.message ?? 'Store connection not found or not accessible');
    }

    const { data: membership } = await serviceClient
      .from('workspace_members')
      .select('role')
      .eq('workspace_id', connection.workspace_id)
      .eq('user_id', user.id)
      .single();
    if (!membership || !['owner', 'admin'].includes(membership.role)) {
      throw new Error('Only workspace owners/admins can set store credentials');
    }

    const { error: upsertError } = await serviceClient
      .from('integration_secrets')
      .upsert({ connection_id: connectionId, access_token: accessToken, api_key: apiKey ?? null });
    if (upsertError) throw new Error(upsertError.message);

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, 'content-type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 400,
      headers: { ...corsHeaders, 'content-type': 'application/json' },
    });
  }
});
