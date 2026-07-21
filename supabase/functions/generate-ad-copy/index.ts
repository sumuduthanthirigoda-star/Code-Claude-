// Generates Meta ad copy (headline/primary text/description) for a campaign
// using an LLM. Requires the ANTHROPIC_API_KEY secret:
//   supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, handleOptions } from '../_shared/cors.ts';

const ANTHROPIC_API_KEY = Deno.env.get('ANTHROPIC_API_KEY');
const LLM_MODEL = Deno.env.get('LLM_MODEL') ?? 'claude-3-5-sonnet-latest';

interface RequestBody {
  campaignId: string;
  productId?: string;
}

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  try {
    if (!ANTHROPIC_API_KEY) {
      throw new Error('ANTHROPIC_API_KEY secret is not configured');
    }

    const { campaignId, productId }: RequestBody = await req.json();
    if (!campaignId) throw new Error('campaignId is required');

    // Scoped to the caller's JWT so RLS enforces workspace membership —
    // this function never uses the service_role key.
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: req.headers.get('Authorization')! } } },
    );

    const { data: campaign, error: campaignError } = await supabase
      .from('campaigns')
      .select('id, name, platforms')
      .eq('id', campaignId)
      .single();

    if (campaignError || !campaign) {
      throw new Error(campaignError?.message ?? 'Campaign not found or not accessible');
    }

    let product: { title: string; description: string | null; price: number | null } | null = null;
    if (productId) {
      const { data, error } = await supabase
        .from('products')
        .select('title, description, price')
        .eq('id', productId)
        .single();
      if (error) throw new Error(error.message);
      product = data;
    }

    const prompt = buildPrompt(campaign.name, campaign.platforms, product);

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: LLM_MODEL,
        max_tokens: 512,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`LLM request failed: ${response.status} ${text}`);
    }

    const completion = await response.json();
    const text = completion.content?.[0]?.text ?? '';
    const parsed = parseAdCopy(text);

    return new Response(JSON.stringify({ ...parsed, model: LLM_MODEL }), {
      headers: { ...corsHeaders, 'content-type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 400,
      headers: { ...corsHeaders, 'content-type': 'application/json' },
    });
  }
});

function buildPrompt(
  campaignName: string,
  platforms: string[],
  product: { title: string; description: string | null; price: number | null } | null,
) {
  const productContext = product
    ? `The ad should promote this specific product:\n- Name: ${product.title}\n- Description: ${product.description ?? 'n/a'}\n- Price: ${product.price != null ? `$${product.price}` : 'n/a'}`
    : 'No specific product was provided — write general brand-awareness copy for the campaign.';

  return `You are a senior performance-marketing copywriter for Meta Ads (${platforms.join(' and ')}).

Campaign name: "${campaignName}"
${productContext}

Write one ad copy variant. Respond with ONLY a JSON object (no markdown fences, no commentary) matching this exact shape:
{"headline": string (max 40 chars), "primaryText": string (max 125 chars), "description": string (max 30 chars)}`;
}

function parseAdCopy(text: string): { headline: string; primaryText: string; description: string } {
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('LLM did not return parseable JSON');
  const parsed = JSON.parse(jsonMatch[0]);
  if (!parsed.headline || !parsed.primaryText) {
    throw new Error('LLM response missing required fields');
  }
  return {
    headline: parsed.headline,
    primaryText: parsed.primaryText,
    description: parsed.description ?? '',
  };
}
