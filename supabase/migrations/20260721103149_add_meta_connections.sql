-- One Meta (Facebook/Instagram) ad account connection per workspace.
-- Written only by the meta-oauth-callback Edge Function (service_role);
-- members get read-only visibility into connection status.
create table public.meta_connections (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  ad_account_id text,
  page_id text,
  status text not null default 'disconnected' check (status in ('disconnected', 'connected', 'error')),
  connected_at timestamptz
);

alter table public.meta_connections enable row level security;

create policy "Members can view their workspace's meta connection"
  on public.meta_connections for select
  using (
    exists (
      select 1 from public.workspace_members m
      where m.workspace_id = meta_connections.workspace_id and m.user_id = auth.uid()
    )
  );

-- Meta access/refresh tokens. RLS is enabled with no policies, so the
-- anon-key Data API can never read or write this table — only the
-- meta-oauth-callback and publish-campaign Edge Functions (service_role) can.
create table public.meta_secrets (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  access_token text not null,
  token_expires_at timestamptz
);

alter table public.meta_secrets enable row level security;

alter table public.campaigns add column meta_campaign_id text;
alter table public.campaigns add column publish_status text not null default 'not_published'
  check (publish_status in ('not_published', 'publishing', 'published', 'error'));
