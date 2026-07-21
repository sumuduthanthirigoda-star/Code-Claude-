// Builds the Facebook OAuth dialog URL for a workspace. The frontend calls
// this while authenticated, then redirects the browser to the returned URL.
// Requires these secrets:
//   supabase secrets set META_APP_ID=... META_STATE_SECRET=$(openssl rand -hex 32)
// META_REDIRECT_URI must exactly match a valid OAuth redirect URI configured
// on the Meta app (usually this function's own URL).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, handleOptions } from '../_shared/cors.ts';
import { signState } from '../_shared/metaState.ts';

const META_APP_ID = Deno.env.get('META_APP_ID');
const META_STATE_SECRET = Deno.env.get('META_STATE_SECRET');
const META_REDIRECT_URI = Deno.env.get('META_REDIRECT_URI');

interface RequestBody {
  workspaceId: string;
}

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  try {
    if (!META_APP_ID || !META_STATE_SECRET || !META_REDIRECT_URI) {
      throw new Error('Meta OAuth secrets are not configured');
    }

    const { workspaceId }: RequestBody = await req.json();
    if (!workspaceId) throw new Error('workspaceId is required');

    const userClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: req.headers.get('Authorization')! } } },
    );

    const { data: { user } } = await userClient.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const { data: membership } = await userClient
      .from('workspace_members')
      .select('role')
      .eq('workspace_id', workspaceId)
      .eq('user_id', user.id)
      .single();
    if (!membership || !['owner', 'admin'].includes(membership.role)) {
      throw new Error('Only workspace owners/admins can connect a Meta ad account');
    }

    const state = await signState(META_STATE_SECRET, workspaceId);
    const url = new URL('https://www.facebook.com/v19.0/dialog/oauth');
    url.searchParams.set('client_id', META_APP_ID);
    url.searchParams.set('redirect_uri', META_REDIRECT_URI);
    url.searchParams.set('state', state);
    url.searchParams.set(
      'scope',
      'ads_management,ads_read,pages_show_list,business_management',
    );

    return new Response(JSON.stringify({ url: url.toString() }), {
      headers: { ...corsHeaders, 'content-type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 400,
      headers: { ...corsHeaders, 'content-type': 'application/json' },
    });
  }
});
