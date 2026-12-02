-- Meeting transcripts: one row per call, optionally linked to a company.
create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  occurred_at timestamptz not null default now(),
  company_id uuid references public.companies (id) on delete set null,
  attendees text,
  source text,
  summary text,
  transcript text not null default '',
  created_by uuid references public.allowed_users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index meetings_company_idx on public.meetings (company_id, occurred_at desc);
create index meetings_occurred_idx on public.meetings (occurred_at desc);

create trigger touch_updated_at before update on public.meetings
  for each row execute function private.touch_updated_at();
create trigger stamp_created_by before insert on public.meetings
  for each row execute function private.stamp_created_by();

alter table public.meetings enable row level security;
create policy members_select on public.meetings for select to authenticated
  using ((select private.is_member()));
create policy members_insert on public.meetings for insert to authenticated
  with check ((select private.is_member()));
create policy members_update on public.meetings for update to authenticated
  using ((select private.is_member())) with check ((select private.is_member()));
create policy admins_delete on public.meetings for delete to authenticated
  using ((select private.is_admin()));

grant select, insert, update, delete on public.meetings to authenticated;
grant all on public.meetings to service_role;

alter publication supabase_realtime add table public.meetings;
