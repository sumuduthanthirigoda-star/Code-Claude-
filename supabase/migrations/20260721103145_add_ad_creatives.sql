-- LLM-generated ad copy variants for a campaign.
create table public.ad_creatives (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  headline text not null,
  primary_text text not null,
  description text,
  model text not null,
  created_at timestamptz not null default now()
);

alter table public.ad_creatives enable row level security;

create policy "Members can view their workspace's ad creatives"
  on public.ad_creatives for select
  using (
    exists (
      select 1 from public.campaigns c
      join public.workspace_members m on m.workspace_id = c.workspace_id
      where c.id = ad_creatives.campaign_id and m.user_id = auth.uid()
    )
  );

create policy "Members can manage their workspace's ad creatives"
  on public.ad_creatives for all
  using (
    exists (
      select 1 from public.campaigns c
      join public.workspace_members m on m.workspace_id = c.workspace_id
      where c.id = ad_creatives.campaign_id and m.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.campaigns c
      join public.workspace_members m on m.workspace_id = c.workspace_id
      where c.id = ad_creatives.campaign_id and m.user_id = auth.uid()
    )
  );
