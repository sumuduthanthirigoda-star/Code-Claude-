// Publishes a campaign + its latest ad creative to Meta via the Marketing
// API: Campaign -> Ad Set -> Ad Creative -> Ad. Everything is created with
// status=PAUSED — this function never turns spend on automatically; a human
// must review and activate it in Meta Ads Manager (or via a future
// activate-campaign function) once satisfied.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, handleOptions } from '../_shared/cors.ts';

const GRAPH_VERSION = 'v19.0';

interface RequestBody {
  campaignId: string;
}

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const userClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization')! } },
  });

  let campaignId: string | undefined;

  try {
    const body: RequestBody = await req.json();
    campaignId = body.campaignId;
    if (!campaignId) throw new Error('campaignId is required');

    const { data: { user } } = await userClient.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const { data: campaign, error: campaignError } = await userClient
      .from('campaigns')
      .select('id, workspace_id, name, platforms, daily_budget')
      .eq('id', campaignId)
      .single();
    if (campaignError || !campaign) {
      throw new Error(campaignError?.message ?? 'Campaign not found or not accessible');
    }

    const { data: membership } = await serviceClient
      .from('workspace_members')
      .select('role')
      .eq('workspace_id', campaign.workspace_id)
      .eq('user_id', user.id)
      .single();
    if (!membership || !['owner', 'admin'].includes(membership.role)) {
      throw new Error('Only workspace owners/admins can publish to Meta');
    }

    const { data: creative } = await userClient
      .from('ad_creatives')
      .select('headline, primary_text, description')
      .eq('campaign_id', campaignId)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();
    if (!creative) throw new Error('Generate ad copy for this campaign before publishing');

    const { data: connection } = await serviceClient
      .from('meta_connections')
      .select('ad_account_id, page_id, status')
      .eq('workspace_id', campaign.workspace_id)
      .single();
    if (!connection || connection.status !== 'connected' || !connection.ad_account_id) {
      throw new Error('Connect a Meta ad account for this workspace first');
    }

    const { data: secret } = await serviceClient
      .from('meta_secrets')
      .select('access_token')
      .eq('workspace_id', campaign.workspace_id)
      .single();
    if (!secret) throw new Error('Missing Meta access token for this workspace');

    await serviceClient
      .from('campaigns')
      .update({ publish_status: 'publishing' })
      .eq('id', campaignId);

    const accountPath = `act_${connection.ad_account_id.replace(/^act_/, '')}`;
    const token = secret.access_token;

    const metaCampaign = await graphPost(accountPath, 'campaigns', token, {
      name: campaign.name,
      objective: 'OUTCOME_TRAFFIC',
      status: 'PAUSED',
      special_ad_categories: [],
    });

    const adSet = await graphPost(accountPath, 'adsets', token, {
      name: `${campaign.name} - Ad Set`,
      campaign_id: metaCampaign.id,
      daily_budget: Math.round(Number(campaign.daily_budget ?? 5) * 100),
      billing_event: 'IMPRESSIONS',
      optimization_goal: 'LINK_CLICKS',
      bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
      publisher_platforms: campaign.platforms,
      targeting: { geo_locations: { countries: ['US'] }, publisher_platforms: campaign.platforms },
      status: 'PAUSED',
    });

    const adCreative = await graphPost(accountPath, 'adcreatives', token, {
      name: `${campaign.name} - Creative`,
      object_story_spec: {
        page_id: connection.page_id,
        link_data: {
          message: creative.primary_text,
          name: creative.headline,
          description: creative.description,
          link: 'https://example.com',
        },
      },
    });

    await graphPost(accountPath, 'ads', token, {
      name: `${campaign.name} - Ad`,
      adset_id: adSet.id,
      creative: { creative_id: adCreative.id },
      status: 'PAUSED',
    });

    await serviceClient
      .from('campaigns')
      .update({ meta_campaign_id: metaCampaign.id, publish_status: 'published' })
      .eq('id', campaignId);

    return new Response(JSON.stringify({ metaCampaignId: metaCampaign.id }), {
      headers: { ...corsHeaders, 'content-type': 'application/json' },
    });
  } catch (error) {
    if (campaignId) {
      await serviceClient
        .from('campaigns')
        .update({ publish_status: 'error' })
        .eq('id', campaignId);
    }
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 400,
      headers: { ...corsHeaders, 'content-type': 'application/json' },
    });
  }
});

async function graphPost(
  accountPath: string,
  edge: string,
  accessToken: string,
  fields: Record<string, unknown>,
): Promise<{ id: string }> {
  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${accountPath}/${edge}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...fields, access_token: accessToken }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Meta API error on ${edge}: ${text}`);
  }
  return res.json();
}
