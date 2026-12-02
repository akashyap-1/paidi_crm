-- Tasks can be hidden until a date (they come back on their own) or archived
-- (kept for the record, out of every working list). The database stamps who
-- did it, so the record holds whoever makes the change.
alter table public.tasks
  add column hidden_until timestamptz,
  add column hidden_by uuid references public.allowed_users (id) on delete set null,
  add column archived_at timestamptz,
  add column archived_by uuid references public.allowed_users (id) on delete set null;

create index tasks_archived_idx on public.tasks (archived_at);

create function private.stamp_task_hide_archive() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.archived_at is null then
    new.archived_by := null;
  elsif old.archived_at is null then
    new.archived_by := coalesce(private.member_id(), new.archived_by);
  end if;
  if new.hidden_until is null then
    new.hidden_by := null;
  elsif old.hidden_until is distinct from new.hidden_until then
    new.hidden_by := coalesce(private.member_id(), new.hidden_by);
  end if;
  return new;
end;
$$;

create trigger stamp_task_hide_archive
  before update of archived_at, hidden_until on public.tasks
  for each row execute function private.stamp_task_hide_archive();
