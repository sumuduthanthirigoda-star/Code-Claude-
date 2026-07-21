-- Product catalog synced in from a workspace's connected store. Rows are
-- written only by the sync-catalog Edge Function (service_role), never by
-- the client, so there is no insert/update/delete policy here.
create table public.products (
  id uuid primary key default gen_random_uuid(),
  connection_id uuid not null references public.store_connections(id) on delete cascade,
  external_id text not null,
  title text not null,
  description text,
  price numeric(10, 2),
  image_url text,
  synced_at timestamptz not null default now(),
  unique (connection_id, external_id)
);

alter table public.products enable row level security;

create policy "Members can view their workspace's products"
  on public.products for select
  using (
    exists (
      select 1 from public.store_connections sc
      join public.workspace_members m on m.workspace_id = sc.workspace_id
      where sc.id = products.connection_id and m.user_id = auth.uid()
    )
  );
