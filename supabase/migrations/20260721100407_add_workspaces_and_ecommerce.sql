-- Multi-business workspaces: a user can belong to (and switch between) several
-- workspaces, each representing one brand/business with its own ad account,
-- store connection, and campaigns.

create type public.workspace_role as enum ('owner', 'admin', 'member');

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  meta_ad_account_id text,
  meta_page_id text,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.workspace_role not null default 'member',
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;

create policy "Members can view their workspaces"
  on public.workspaces for select
  using (
    exists (
      select 1 from public.workspace_members m
      where m.workspace_id = workspaces.id and m.user_id = auth.uid()
    )
  );

create policy "Authenticated users can create workspaces"
  on public.workspaces for insert
  with check (auth.uid() = created_by);

create policy "Owners and admins can update their workspace"
  on public.workspaces for update
  using (
    exists (
      select 1 from public.workspace_members m
      where m.workspace_id = workspaces.id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'admin')
    )
  );

create policy "Owners can delete their workspace"
  on public.workspaces for delete
  using (
    exists (
      select 1 from public.workspace_members m
      where m.workspace_id = workspaces.id
        and m.user_id = auth.uid()
        and m.role = 'owner'
    )
  );

create policy "Members can view their workspace's membership list"
  on public.workspace_members for select
  using (
    exists (
      select 1 from public.workspace_members m
      where m.workspace_id = workspace_members.workspace_id and m.user_id = auth.uid()
    )
  );

create policy "Owners and admins can add members"
  on public.workspace_members for insert
  with check (
    exists (
      select 1 from public.workspace_members m
      where m.workspace_id = workspace_members.workspace_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'admin')
    )
  );

create policy "Owners and admins can remove members"
  on public.workspace_members for delete
  using (
    exists (
      select 1 from public.workspace_members m
      where m.workspace_id = workspace_members.workspace_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'admin')
    )
  );

-- Whoever creates a workspace automatically becomes its owner.
create or replace function public.handle_new_workspace()
returns trigger as $$
begin
  insert into public.workspace_members (workspace_id, user_id, role)
  values (new.id, new.created_by, 'owner');
  return new;
end;
$$ language plpgsql security definer;

create trigger on_workspace_created
  after insert on public.workspaces
  for each row execute procedure public.handle_new_workspace();

-- Per-workspace e-commerce store connection (Shopify, WooCommerce, or a
-- generic custom REST catalog). Credentials never live here — see
-- integration_secrets below, which the Data API cannot reach.
create table public.store_connections (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  provider text not null check (provider in ('shopify', 'woocommerce', 'custom_rest')),
  store_url text not null,
  status text not null default 'disconnected' check (status in ('disconnected', 'connected', 'error')),
  last_synced_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.store_connections enable row level security;

create policy "Members can view their workspace's store connections"
  on public.store_connections for select
  using (
    exists (
      select 1 from public.workspace_members m
      where m.workspace_id = store_connections.workspace_id and m.user_id = auth.uid()
    )
  );

create policy "Owners and admins can manage store connections"
  on public.store_connections for all
  using (
    exists (
      select 1 from public.workspace_members m
      where m.workspace_id = store_connections.workspace_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'admin')
    )
  )
  with check (
    exists (
      select 1 from public.workspace_members m
      where m.workspace_id = store_connections.workspace_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'admin')
    )
  );

-- Access tokens / API keys for store connections. RLS is enabled with no
-- policies for anon/authenticated, so the anon-key Data API can never read
-- or write this table — only server-side code using the service_role key
-- (e.g. a Supabase Edge Function) can reach it.
create table public.integration_secrets (
  connection_id uuid primary key references public.store_connections(id) on delete cascade,
  access_token text not null,
  api_key text,
  created_at timestamptz not null default now()
);

alter table public.integration_secrets enable row level security;

-- Campaigns belong to a workspace and target one or both Meta placements.
create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  platforms text[] not null default array['facebook', 'instagram'],
  status text not null default 'draft' check (status in ('draft', 'active', 'paused', 'completed')),
  daily_budget numeric(10, 2),
  created_at timestamptz not null default now(),
  constraint campaigns_platforms_valid check (
    platforms <@ array['facebook', 'instagram']::text[] and array_length(platforms, 1) > 0
  )
);

alter table public.campaigns enable row level security;

create policy "Members can view their workspace's campaigns"
  on public.campaigns for select
  using (
    exists (
      select 1 from public.workspace_members m
      where m.workspace_id = campaigns.workspace_id and m.user_id = auth.uid()
    )
  );

create policy "Members can manage their workspace's campaigns"
  on public.campaigns for all
  using (
    exists (
      select 1 from public.workspace_members m
      where m.workspace_id = campaigns.workspace_id and m.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.workspace_members m
      where m.workspace_id = campaigns.workspace_id and m.user_id = auth.uid()
    )
  );

-- Business-level fields now live on workspaces, not the individual user.
alter table public.users_profile drop column if exists business_name;
alter table public.users_profile drop column if exists meta_ad_account_id;
