-- Season Planung: change history.
-- A trigger on season_plan_rows writes one history entry per changed field.
-- Class + spec of one column are logged together ("Holy Priest -> Shadow Priest").
-- edited_by is an optional, self-chosen name the browser sends along with each change.
-- History is read-only for clients: only the trigger (security definer) inserts.

alter table public.season_plan_rows add column if not exists edited_by text;

create table if not exists public.season_plan_history (
  id          bigint generated always as identity primary key,
  row_id      uuid,
  row_name    text,
  row_kind    text,
  action      text not null check (action in ('insert', 'update', 'delete')),
  field       text,
  old_value   text,
  new_value   text,
  edited_by   text,
  changed_at  timestamptz not null default now()
);

create index if not exists season_plan_history_changed_at_idx on public.season_plan_history (changed_at desc);

alter table public.season_plan_history enable row level security;
drop policy if exists "season_plan_history read" on public.season_plan_history;
create policy "season_plan_history read" on public.season_plan_history
  for select to anon, authenticated using (true);

create or replace function public.season_plan_slot(cls text, spec text)
returns text language sql immutable as $$
  select case when cls is null then null
              when spec is null then cls
              else spec || ' ' || cls end
$$;

create or replace function public.season_plan_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  who text;
begin
  if tg_op = 'INSERT' then
    insert into season_plan_history (row_id, row_name, row_kind, action, edited_by)
    values (new.id, new.name, new.kind, 'insert', new.edited_by);
    return new;
  end if;

  if tg_op = 'DELETE' then
    insert into season_plan_history (row_id, row_name, row_kind, action, old_value, edited_by)
    values (old.id, old.name, old.kind, 'delete',
            concat_ws(' / ', season_plan_slot(old.current_class, old.current_spec), season_plan_slot(old.next_class, old.next_spec)),
            old.edited_by);
    return old;
  end if;

  who := new.edited_by;

  if new.name is distinct from old.name then
    insert into season_plan_history (row_id, row_name, row_kind, action, field, old_value, new_value, edited_by)
    values (new.id, new.name, new.kind, 'update', 'name', old.name, new.name, who);
  end if;
  if season_plan_slot(new.current_class, new.current_spec) is distinct from season_plan_slot(old.current_class, old.current_spec) then
    insert into season_plan_history (row_id, row_name, row_kind, action, field, old_value, new_value, edited_by)
    values (new.id, new.name, new.kind, 'update', 'current',
            season_plan_slot(old.current_class, old.current_spec), season_plan_slot(new.current_class, new.current_spec), who);
  end if;
  if season_plan_slot(new.next_class, new.next_spec) is distinct from season_plan_slot(old.next_class, old.next_spec) then
    insert into season_plan_history (row_id, row_name, row_kind, action, field, old_value, new_value, edited_by)
    values (new.id, new.name, new.kind, 'update', 'next',
            season_plan_slot(old.next_class, old.next_spec), season_plan_slot(new.next_class, new.next_spec), who);
  end if;
  if season_plan_slot(new.alt_class, new.alt_spec) is distinct from season_plan_slot(old.alt_class, old.alt_spec) then
    insert into season_plan_history (row_id, row_name, row_kind, action, field, old_value, new_value, edited_by)
    values (new.id, new.name, new.kind, 'update', 'alt',
            season_plan_slot(old.alt_class, old.alt_spec), season_plan_slot(new.alt_class, new.alt_spec), who);
  end if;
  if new.note is distinct from old.note then
    insert into season_plan_history (row_id, row_name, row_kind, action, field, old_value, new_value, edited_by)
    values (new.id, new.name, new.kind, 'update', 'note', old.note, new.note, who);
  end if;
  if new.fix is distinct from old.fix then
    insert into season_plan_history (row_id, row_name, row_kind, action, field, old_value, new_value, edited_by)
    values (new.id, new.name, new.kind, 'update', 'fix', old.fix::text, new.fix::text, who);
  end if;
  if new.helper is distinct from old.helper then
    insert into season_plan_history (row_id, row_name, row_kind, action, field, old_value, new_value, edited_by)
    values (new.id, new.name, new.kind, 'update', 'helper', old.helper::text, new.helper::text, who);
  end if;
  -- position and edited_by alone are not logged.
  return new;
end;
$$;

drop trigger if exists season_plan_log on public.season_plan_rows;
create trigger season_plan_log
  after insert or update or delete on public.season_plan_rows
  for each row execute function public.season_plan_log();

alter publication supabase_realtime add table public.season_plan_history;
