# AdPilot — AI Meta Ads Dashboard

A multi-business dashboard for small-to-medium e-commerce brands and agencies that automates, optimizes, and generates AI-driven advertising campaigns for Facebook and Instagram (Meta Ads), using ML for predictive budget allocation/targeting and LLMs for ad copy and creative strategy.

Stack: **React + TypeScript (Vite)** on **Netlify**, backed by **Supabase** (Postgres, Auth, RLS).

## Data model

- `users_profile` — one row per authenticated user (`auth.users`).
- `workspaces` / `workspace_members` — a workspace represents one brand/business; users can belong to and switch between several. Roles: `owner`, `admin`, `member`.
- `campaigns` — scoped to a workspace, with a `platforms` array (`facebook`/`instagram`, either or both) driving Meta ad placement targeting.
- `store_connections` — per-workspace e-commerce integration metadata (Shopify, WooCommerce, or a custom REST catalog).
- `integration_secrets` — access tokens for store connections. RLS is enabled with **no** policies, so the anon-key Data API can never read/write it; only server-side code with the `service_role` key (e.g. a Supabase Edge Function) can reach it.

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
