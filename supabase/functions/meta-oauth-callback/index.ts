// Meta redirects the user's browser here after they approve access, with
// no Supabase session attached — authenticity comes entirely from the
// signed `state` param minted by meta-oauth-start. Requires:
//   supabase secrets set META_APP_SECRET=... (in addition to the secrets
//   meta-oauth-start already needs)
import { createClient } from 'npm:@supabase/supabase-js@2';
import { verifyState } from '../_shared/metaState.ts';

const META_APP_ID = Deno.env.get('META_APP_ID');
const META_APP_SECRET = Deno.env.get('META_APP_SECRET');
const META_STATE_SECRET = Deno.env.get('META_STATE_SECRET');
const META_REDIRECT_URI = Deno.env.get('META_REDIRECT_URI');
const APP_URL = Deno.env.get('APP_URL') ?? 'http://localhost:5173';

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const oauthError = url.searchParams.get('error_description');

  const serviceClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  let workspaceId: string | null = null;

  try {
    if (oauthError) throw new Error(oauthError);
    if (!code || !state) throw new Error('Missing code/state from Meta redirect');
    if (!META_APP_ID || !META_APP_SECRET || !META_STATE_SECRET || !META_REDIRECT_URI) {
      throw new Error('Meta OAuth secrets are not configured');
    }

    workspaceId = await verifyState(META_STATE_SECRET, state);

    const tokenUrl = new URL('https://graph.facebook.com/v19.0/oauth/access_token');
    tokenUrl.searchParams.set('client_id', META_APP_ID);
    tokenUrl.searchParams.set('client_secret', META_APP_SECRET);
    tokenUrl.searchParams.set('redirect_uri', META_REDIRECT_URI);
    tokenUrl.searchParams.set('code', code);

    const tokenRes = await fetch(tokenUrl);
    if (!tokenRes.ok) throw new Error(`Token exchange failed: ${await tokenRes.text()}`);
    const { access_token: shortLivedToken } = await tokenRes.json();

    // Exchange for a long-lived token (~60 days) so it doesn't expire hourly.
    const exchangeUrl = new URL('https://graph.facebook.com/v19.0/oauth/access_token');
    exchangeUrl.searchParams.set('grant_type', 'fb_exchange_token');
    exchangeUrl.searchParams.set('client_id', META_APP_ID);
    exchangeUrl.searchParams.set('client_secret', META_APP_SECRET);
    exchangeUrl.searchParams.set('fb_exchange_token', shortLivedToken);

    const exchangeRes = await fetch(exchangeUrl);
    if (!exchangeRes.ok) throw new Error(`Long-lived token exchange failed: ${await exchangeRes.text()}`);
    const { access_token: accessToken, expires_in: expiresIn } = await exchangeRes.json();

    const [adAccountsRes, pagesRes] = await Promise.all([
      fetch(`https://graph.facebook.com/v19.0/me/adaccounts?access_token=${accessToken}`),
      fetch(`https://graph.facebook.com/v19.0/me/accounts?access_token=${accessToken}`),
    ]);
    const adAccounts = await adAccountsRes.json();
    const pages = await pagesRes.json();

    const adAccountId = adAccounts?.data?.[0]?.id ?? null;
    const pageId = pages?.data?.[0]?.id ?? null;

    await serviceClient.from('meta_secrets').upsert({
      workspace_id: workspaceId,
      access_token: accessToken,
      token_expires_at: expiresIn
        ? new Date(Date.now() + expiresIn * 1000).toISOString()
        : null,
    });

    await serviceClient.from('meta_connections').upsert({
      workspace_id: workspaceId,
      ad_account_id: adAccountId,
      page_id: pageId,
      status: 'connected',
      connected_at: new Date().toISOString(),
    });

    return Response.redirect(`${APP_URL}/?meta_connected=1`, 302);
  } catch (error) {
    if (workspaceId) {
      await serviceClient
        .from('meta_connections')
        .upsert({ workspace_id: workspaceId, status: 'error' });
    }
    const message = encodeURIComponent((error as Error).message);
    return Response.redirect(`${APP_URL}/?meta_error=${message}`, 302);
  }
});
