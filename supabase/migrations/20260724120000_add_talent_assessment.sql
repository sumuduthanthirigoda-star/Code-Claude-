-- Forced-choice talent assessments ("would you rather" style personality
-- tests, e.g. OPQ-style Most/Least questionnaires). A workspace defines a
-- set of traits, builds a template out of 4-statement blocks (each
-- statement tagged with the trait it measures + a scoring direction),
-- invites a candidate by email, and the candidate answers with no login
-- via a tokenized link. Scoring is ipsative (ranks traits against each
-- other for one candidate) rather than normative, which is inherent to
-- forced-choice formats — see supabase/functions/_shared/scoring.ts.

create table public.assessment_traits (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  unique (workspace_id, name)
);

create table public.assessment_templates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title text not null,
  role_title text,
  time_limit_minutes integer not null default 30 check (time_limit_minutes > 0),
  status text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Each block is one "Question N": a group of statements the candidate ranks
-- via Most/Least. Capped at 4 statements (position 1-4) to match the
-- classic forced-choice format; send-assessment-invite additionally
-- verifies every block has exactly 4 before a template can be used.
create table public.assessment_blocks (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.assessment_templates(id) on delete cascade,
  position integer not null check (position > 0),
  created_at timestamptz not null default now(),
  unique (template_id, position)
);

create table public.assessment_statements (
  id uuid primary key default gen_random_uuid(),
  block_id uuid not null references public.assessment_blocks(id) on delete cascade,
  trait_id uuid not null references public.assessment_traits(id) on delete restrict,
  text text not null,
  -- Scoring weight for this statement's trait: +1 if picking it as "most
  -- like me" should credit the trait, -1 if the statement is worded so
  -- that endorsing it actually indicates a *low* level of the trait.
  direction smallint not null default 1 check (direction in (1, -1)),
  position integer not null check (position between 1 and 4),
  created_at timestamptz not null default now(),
  unique (block_id, position)
);

create table public.assessment_invitations (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.assessment_templates(id) on delete cascade,
  candidate_email text not null,
  candidate_name text,
  -- Opaque, unguessable link token (see send-assessment-invite). Never
  -- derived from the candidate's email/name so the emailed URL is the only
  -- way to reach the test.
  token text not null unique,
  status text not null default 'pending'
    check (status in ('pending', 'sent', 'in_progress', 'completed', 'expired')),
  invited_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  expires_at timestamptz not null default (now() + interval '14 days')
);

create index assessment_invitations_template_idx on public.assessment_invitations (template_id);

create table public.assessment_responses (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references public.assessment_invitations(id) on delete cascade,
  block_id uuid not null references public.assessment_blocks(id) on delete cascade,
  most_statement_id uuid not null references public.assessment_statements(id),
  least_statement_id uuid not null references public.assessment_statements(id),
  answered_at timestamptz not null default now(),
  unique (invitation_id, block_id),
  check (most_statement_id <> least_statement_id)
);

-- Final per-trait tally for a completed invitation. `appearances` is how
-- many answered blocks included that trait at all, i.e. the number of
-- chances the candidate had to move it — needed to interpret/normalize
-- raw_score, since blocks don't all cover the same traits.
create table public.assessment_trait_scores (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references public.assessment_invitations(id) on delete cascade,
  trait_id uuid not null references public.assessment_traits(id) on delete cascade,
  raw_score integer not null,
  appearances integer not null,
  computed_at timestamptz not null default now(),
  unique (invitation_id, trait_id)
);

alter table public.assessment_traits enable row level security;
alter table public.assessment_templates enable row level security;
alter table public.assessment_blocks enable row level security;
alter table public.assessment_statements enable row level security;
alter table public.assessment_invitations enable row level security;
alter table public.assessment_responses enable row level security;
alter table public.assessment_trait_scores enable row level security;

-- Traits: workspace members view, owners/admins manage (same shape as
-- store_connections).
create policy "Members can view their workspace's traits"
  on public.assessment_traits for select
  using (
    exists (
      select 1 from public.workspace_members m
      where m.workspace_id = assessment_traits.workspace_id and m.user_id = auth.uid()
    )
  );

create policy "Owners and admins can manage traits"
  on public.assessment_traits for all
  using (
    exists (
      select 1 from public.workspace_members m
      where m.workspace_id = assessment_traits.workspace_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'admin')
    )
  )
  with check (
    exists (
      select 1 from public.workspace_members m
      where m.workspace_id = assessment_traits.workspace_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'admin')
    )
  );

-- Templates: same pattern.
create policy "Members can view their workspace's templates"
  on public.assessment_templates for select
  using (
    exists (
      select 1 from public.workspace_members m
      where m.workspace_id = assessment_templates.workspace_id and m.user_id = auth.uid()
    )
  );

create policy "Owners and admins can manage templates"
  on public.assessment_templates for all
  using (
    exists (
      select 1 from public.workspace_members m
      where m.workspace_id = assessment_templates.workspace_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'admin')
    )
  )
  with check (
    exists (
      select 1 from public.workspace_members m
      where m.workspace_id = assessment_templates.workspace_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'admin')
    )
    and created_by = auth.uid()
  );

-- Blocks/statements: workspace derived via the parent template.
create policy "Members can view blocks of their workspace's templates"
  on public.assessment_blocks for select
  using (
    exists (
      select 1 from public.assessment_templates t
      join public.workspace_members m on m.workspace_id = t.workspace_id
      where t.id = assessment_blocks.template_id and m.user_id = auth.uid()
    )
  );

create policy "Owners and admins can manage blocks"
  on public.assessment_blocks for all
  using (
    exists (
      select 1 from public.assessment_templates t
      join public.workspace_members m on m.workspace_id = t.workspace_id
      where t.id = assessment_blocks.template_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'admin')
    )
  )
  with check (
    exists (
      select 1 from public.assessment_templates t
      join public.workspace_members m on m.workspace_id = t.workspace_id
      where t.id = assessment_blocks.template_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'admin')
    )
  );

create policy "Members can view statements of their workspace's templates"
  on public.assessment_statements for select
  using (
    exists (
      select 1 from public.assessment_blocks b
      join public.assessment_templates t on t.id = b.template_id
      join public.workspace_members m on m.workspace_id = t.workspace_id
      where b.id = assessment_statements.block_id and m.user_id = auth.uid()
    )
  );

create policy "Owners and admins can manage statements"
  on public.assessment_statements for all
  using (
    exists (
      select 1 from public.assessment_blocks b
      join public.assessment_templates t on t.id = b.template_id
      join public.workspace_members m on m.workspace_id = t.workspace_id
      where b.id = assessment_statements.block_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'admin')
    )
  )
  with check (
    exists (
      select 1 from public.assessment_blocks b
      join public.assessment_templates t on t.id = b.template_id
      join public.workspace_members m on m.workspace_id = t.workspace_id
      where b.id = assessment_statements.block_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'admin')
    )
  );

-- Invitations: members can view; only owners/admins can create/update, and
-- only for their own workspace's templates. Insert must be self-attributed.
create policy "Members can view their workspace's invitations"
  on public.assessment_invitations for select
  using (
    exists (
      select 1 from public.assessment_templates t
      join public.workspace_members m on m.workspace_id = t.workspace_id
      where t.id = assessment_invitations.template_id and m.user_id = auth.uid()
    )
  );

create policy "Owners and admins can create invitations"
  on public.assessment_invitations for insert
  with check (
    invited_by = auth.uid()
    and exists (
      select 1 from public.assessment_templates t
      join public.workspace_members m on m.workspace_id = t.workspace_id
      where t.id = assessment_invitations.template_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'admin')
    )
  );

-- Responses and computed scores are written only by the token-based edge
-- functions (submit-assessment-response, using the service_role key) since
-- the candidate never holds a Supabase session. Members get read-only
-- access to review results; no insert/update/delete policy exists for
-- anon/authenticated on these two tables.
create policy "Members can view their workspace's responses"
  on public.assessment_responses for select
  using (
    exists (
      select 1 from public.assessment_invitations i
      join public.assessment_templates t on t.id = i.template_id
      join public.workspace_members m on m.workspace_id = t.workspace_id
      where i.id = assessment_responses.invitation_id and m.user_id = auth.uid()
    )
  );

create policy "Members can view their workspace's trait scores"
  on public.assessment_trait_scores for select
  using (
    exists (
      select 1 from public.assessment_invitations i
      join public.assessment_templates t on t.id = i.template_id
      join public.workspace_members m on m.workspace_id = t.workspace_id
      where i.id = assessment_trait_scores.invitation_id and m.user_id = auth.uid()
    )
  );
