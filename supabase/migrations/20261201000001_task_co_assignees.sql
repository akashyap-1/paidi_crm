-- More than one person can own a task. assignee_id stays the lead (the
-- follow-up job and older code use it); co_assignee_ids lists everyone else.
alter table public.tasks
  add column co_assignee_ids uuid[] not null default '{}';

create index tasks_co_assignees_idx on public.tasks using gin (co_assignee_ids);
