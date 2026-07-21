// Pulls the product catalog from a workspace's connected store (Shopify,
// WooCommerce, or a custom REST API) and upserts it into `products`.
// Reads the store's access token from `integration_secrets`, which is only
// reachable with the service_role key — never from the browser.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, handleOptions } from '../_shared/cors.ts';

interface RequestBody {
  connectionId: string;
}

interface CatalogProduct {
  external_id: string;
  title: string;
  description: string | null;
  price: number | null;
  image_url: string | null;
}

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const userClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization')! } },
  });

  let connectionId: string | undefined;

  try {
    const body: RequestBody = await req.json();
    connectionId = body.connectionId;
    if (!connectionId) throw new Error('connectionId is required');

    const { data: { user } } = await userClient.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    // RLS scopes this select to workspaces the caller belongs to.
    const { data: connection, error: connectionError } = await userClient
      .from('store_connections')
      .select('id, workspace_id, provider, store_url')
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
      throw new Error('Only workspace owners/admins can sync the catalog');
    }

    const { data: secret, error: secretError } = await serviceClient
      .from('integration_secrets')
      .select('access_token, api_key')
      .eq('connection_id', connectionId)
      .single();
    if (secretError || !secret) {
      throw new Error('No credentials stored for this connection yet');
    }

    const products = await fetchCatalog(connection.provider, connection.store_url, secret);

    if (products.length > 0) {
      const { error: upsertError } = await serviceClient.from('products').upsert(
        products.map((p) => ({ ...p, connection_id: connectionId, synced_at: new Date().toISOString() })),
        { onConflict: 'connection_id,external_id' },
      );
      if (upsertError) throw new Error(upsertError.message);
    }

    await serviceClient
      .from('store_connections')
      .update({ status: 'connected', last_synced_at: new Date().toISOString() })
      .eq('id', connectionId);

    return new Response(JSON.stringify({ synced: products.length }), {
      headers: { ...corsHeaders, 'content-type': 'application/json' },
    });
  } catch (error) {
    if (connectionId) {
      await serviceClient
        .from('store_connections')
        .update({ status: 'error' })
        .eq('id', connectionId);
    }
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 400,
      headers: { ...corsHeaders, 'content-type': 'application/json' },
    });
  }
});

async function fetchCatalog(
  provider: string,
  storeUrl: string,
  secret: { access_token: string; api_key: string | null },
): Promise<CatalogProduct[]> {
  if (provider === 'shopify') {
    const res = await fetch(`${storeUrl.replace(/\/$/, '')}/admin/api/2024-01/products.json?limit=100`, {
      headers: { 'X-Shopify-Access-Token': secret.access_token },
    });
    if (!res.ok) throw new Error(`Shopify API error: ${res.status}`);
    const { products } = await res.json();
    return products.map((p: Record<string, unknown>) => {
      const variant = (p.variants as Array<Record<string, unknown>>)?.[0];
      const image = p.image as Record<string, unknown> | null;
      return {
        external_id: String(p.id),
        title: p.title as string,
        description: (p.body_html as string) ?? null,
        price: variant?.price ? Number(variant.price) : null,
        image_url: (image?.src as string) ?? null,
      };
    });
  }

  if (provider === 'woocommerce') {
    const auth = btoa(`${secret.api_key}:${secret.access_token}`);
    const res = await fetch(`${storeUrl.replace(/\/$/, '')}/wp-json/wc/v3/products?per_page=100`, {
      headers: { Authorization: `Basic ${auth}` },
    });
    if (!res.ok) throw new Error(`WooCommerce API error: ${res.status}`);
    const products = await res.json();
    return products.map((p: Record<string, unknown>) => ({
      external_id: String(p.id),
      title: p.name as string,
      description: (p.short_description as string) ?? null,
      price: p.price ? Number(p.price) : null,
      image_url: (p.images as Array<Record<string, unknown>>)?.[0]?.src as string ?? null,
    }));
  }

  // custom_rest: expects a JSON array at `${storeUrl}/products`, each item
  // shaped like { id, title, description, price, image_url }.
  const res = await fetch(`${storeUrl.replace(/\/$/, '')}/products`, {
    headers: { Authorization: `Bearer ${secret.access_token}` },
  });
  if (!res.ok) throw new Error(`Custom store API error: ${res.status}`);
  const products = await res.json();
  return products.map((p: Record<string, unknown>) => ({
    external_id: String(p.id),
    title: p.title as string,
    description: (p.description as string) ?? null,
    price: p.price != null ? Number(p.price) : null,
    image_url: (p.image_url as string) ?? null,
  }));
}
