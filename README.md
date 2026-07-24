# AdPilot — AI Meta Ads Dashboard

A multi-business dashboard for small-to-medium e-commerce brands and agencies that automates, optimizes, and generates AI-driven advertising campaigns for Facebook and Instagram (Meta Ads), using ML for predictive budget allocation/targeting and LLMs for ad copy and creative strategy.

Stack: **React + TypeScript (Vite)** on **Netlify**, backed by **Supabase** (Postgres, Auth, RLS).

## Data model

- `users_profile` — one row per authenticated user (`auth.users`).
- `workspaces` / `workspace_members` — a workspace represents one brand/business; users can belong to and switch between several. Roles: `owner`, `admin`, `member`.
- `campaigns` — scoped to a workspace, with a `platforms` array (`facebook`/`instagram`, either or both) driving Meta ad placement targeting.
- `store_connections` — per-workspace e-commerce integration metadata (Shopify, WooCommerce, or a custom REST catalog).
- `integration_secrets` — access tokens for store connections. RLS is enabled with **no** policies, so the anon-key Data API can never read/write it; only server-side code with the `service_role` key (e.g. a Supabase Edge Function) can reach it.
- `products` — catalog synced in from a store connection; written only by the `sync-catalog` function.
- `ad_creatives` — LLM-generated ad copy variants for a campaign.
- `meta_connections` / `meta_secrets` — one Meta ad account connection per workspace; `meta_secrets` (the access token) follows the same no-client-policy pattern as `integration_secrets`.
- `assessment_traits` / `assessment_templates` / `assessment_blocks` / `assessment_statements` — a workspace-scoped forced-choice ("Most/Least") talent-assessment builder. A template is a set of question blocks; each block holds up to 4 statements, each statement tagged with the trait it measures and a `direction` (+1/-1) that is the per-statement scoring weight.
- `assessment_invitations` — one row per candidate invited to a template, keyed by an unguessable `token` (the candidate has no Supabase session — the emailed link *is* their auth).
- `assessment_responses` / `assessment_trait_scores` — a candidate's Most/Least pick per block, and the final per-trait tally computed once every block is answered. RLS only grants workspace members read access; all writes go through the token-based edge functions using the `service_role` key.

### Assessment scoring model

Scoring is **ipsative**: for each answered block, the statement picked "most like me" credits its trait by `direction`, and the statement picked "least like me" credits its trait by `-direction` (see `supabase/functions/_shared/scoring.ts`, unit-tested in `scoring.test.ts`, run with `deno test supabase/functions/_shared/scoring.test.ts`). Raw per-trait scores only rank traits against each other for one candidate — they are not directly comparable across candidates without a normative conversion, which is inherent to forced-choice formats. `appearances` (how many answered blocks included a trait at all) is tracked alongside `raw_score` so scores can be normalized later if needed.

## Edge Functions

Located in `supabase/functions/`, deployed with `npx supabase functions deploy <name>`.

| Function | Purpose | Required secrets |
|---|---|---|
| `generate-ad-copy` | Calls an LLM to write a headline/primary text/description for a campaign (optionally grounded in one product). | `ANTHROPIC_API_KEY` |
| `save-store-credentials` | The only write path into `integration_secrets` — stores a store connection's access token/API key. | *(none beyond project secrets)* |
| `sync-catalog` | Fetches the product catalog from Shopify/WooCommerce/a custom REST API and upserts it into `products`. | *(uses the stored connection's own token)* |
| `meta-oauth-start` | Builds the signed Facebook OAuth dialog URL for a workspace. | `META_APP_ID`, `META_STATE_SECRET`, `META_REDIRECT_URI` |
| `meta-oauth-callback` | Handles Meta's OAuth redirect, exchanges the code for a long-lived token, stores it. Public endpoint (`verify_jwt = false`) — trust comes from the signed `state` param, not a Supabase session. | above, plus `META_APP_SECRET`, `APP_URL` |
| `publish-campaign` | Publishes a campaign + its latest ad creative to Meta (Campaign → Ad Set → Ad Creative → Ad), always created **paused** — nothing goes live/spends money without a human activating it in Ads Manager. | *(uses the workspace's stored Meta token)* |
| `send-assessment-invite` | Validates a template is ready (every block has exactly 4 statements), generates a candidate invitation token, and emails the candidate a link via Resend. | `RESEND_API_KEY`, optionally `APP_URL`, `ASSESSMENT_EMAIL_FROM` |
| `get-assessment` | Public (`verify_jwt = false`) — a candidate loads their assessment by token. Never returns each statement's trait/direction, so the forced-choice format can't be gamed client-side. | *(none beyond project secrets)* |
| `submit-assessment-response` | Public (`verify_jwt = false`) — records one block's Most/Least answer, re-validating the forced-choice constraint server-side. Once every block is answered, computes final trait scores and marks the invitation completed. | *(none beyond project secrets)* |

Set secrets with `npx supabase secrets set KEY=value` (or in bulk via `--env-file`). `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are provided automatically to every function.

Setting up a real Meta app additionally requires registering an app at developers.facebook.com, requesting the `ads_management` permission (App Review), and adding `META_REDIRECT_URI` as a valid OAuth redirect URI on that app.

## Local development

```bash
npm install
cp .env.example .env.local   # fill in your Supabase project URL + anon key
npm run dev
```

## Environment variables

| Variable | Description | Where to find it |
|---|---|---|
| `VITE_SUPABASE_URL` | Your Supabase project URL | Supabase Dashboard → Project Settings → API |
| `VITE_SUPABASE_ANON_KEY` | Public anon key (safe for frontend, enforced by RLS) | Supabase Dashboard → Project Settings → API |

## Supabase

Schema migrations live in `supabase/migrations/`. To apply them against your project:

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

For local Postgres/Auth via Docker: `npx supabase start`.

## Deployment

Connected to Netlify for continuous deployment from `main` (see `netlify.toml`). Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Netlify's Site configuration → Environment variables, scoped to Production.

## Scripts

- `npm run dev` — local dev server
- `npm run build` — type-check + production build
- `npm run lint` — oxlint
- `npm run preview` — preview the production build locally
