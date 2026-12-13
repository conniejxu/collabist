-- The Collabist: dismiss a pending rep invite (Dec 13, 2026). NOT LIVE until Connie OKs it.
-- Dismissing moves the invite into rep_invites_dismissed (whole row kept as JSON), so it
-- leaves the Reps tab, can't be claimed at sign-in, and gets no more nudges.
-- Undo for one invite: select public.collabist_restore_invite('<invite id>');
-- Undo everything: see the bottom of this file.

create table if not exists public.rep_invites_dismissed (
  id uuid primary key,                 -- the invite's own id
  program_id uuid not null,
  email text,
  first_name text,
  row_data jsonb not null,             -- the full invite row, for restoring
  dismissed_at timestamptz not null default now(),
  dismissed_by uuid
);
create index if not exists rep_invites_dismissed_program on public.rep_invites_dismissed (program_id, dismissed_at desc);
alter table public.rep_invites_dismissed enable row level security;
drop policy if exists rep_invites_dismissed_admin_read on public.rep_invites_dismissed;
create policy rep_invites_dismissed_admin_read on public.rep_invites_dismissed
  for select to authenticated using (public.is_admin(program_id));
revoke insert, update, delete on public.rep_invites_dismissed from anon, authenticated;
grant select on public.rep_invites_dismissed to authenticated;  -- the read rule above needs this

create or replace function public.collabist_dismiss_invite(p_invite uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.rep_invites;
begin
  select * into r from public.rep_invites where id = p_invite for update;
  if not found then raise exception 'That invite is already gone.'; end if;
  if not coalesce(public.is_admin(r.program_id), false) then raise exception 'Only the brand owner can dismiss invites.'; end if;
  if r.claimed_at is not null then raise exception 'They already joined. Use Remove on the roster instead.'; end if;
  insert into public.rep_invites_dismissed (id, program_id, email, first_name, row_data, dismissed_by)
  values (r.id, r.program_id, r.email, r.first_name, to_jsonb(r), auth.uid())
  on conflict (id) do update set row_data = excluded.row_data, dismissed_at = now(), dismissed_by = excluded.dismissed_by;
  delete from public.rep_invites where id = r.id;
end $$;

create or replace function public.collabist_restore_invite(p_invite uuid) returns void
language plpgsql security definer set search_path = public as $$
declare d public.rep_invites_dismissed;
begin
  select * into d from public.rep_invites_dismissed where id = p_invite for update;
  if not found then raise exception 'Nothing to undo.'; end if;
  -- auth.uid() is null when run from the SQL editor; owners can restore only their own brand's.
  if auth.uid() is not null and not coalesce(public.is_admin(d.program_id), false) then raise exception 'Only the brand owner can undo this.'; end if;
  if exists (select 1 from public.rep_invites where lower(email) = lower(d.email)) then raise exception 'That email is already invited again.'; end if;
  insert into public.rep_invites select * from jsonb_populate_record(null::public.rep_invites, d.row_data);
  delete from public.rep_invites_dismissed where id = p_invite;
end $$;

revoke all on function public.collabist_dismiss_invite(uuid) from public, anon;
revoke all on function public.collabist_restore_invite(uuid) from public, anon;
grant execute on function public.collabist_dismiss_invite(uuid) to authenticated;
grant execute on function public.collabist_restore_invite(uuid) to authenticated;

-- UNDO EVERYTHING (restores every dismissed invite first):
-- do $$ declare x uuid; begin for x in select id from public.rep_invites_dismissed loop
--   begin perform public.collabist_restore_invite(x); exception when others then raise notice 'kept %: %', x, sqlerrm; end; end loop; end $$;
-- drop function public.collabist_dismiss_invite(uuid); drop function public.collabist_restore_invite(uuid);
-- drop table public.rep_invites_dismissed;  -- only once it is empty
