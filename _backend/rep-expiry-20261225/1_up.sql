-- Rep invite + gift time limits (Dec 25, 2026). DRAFT: not run anywhere live.
-- Connie's defaults (card, Dec 25 1:33 AM UTC): invites end 14 days after they're sent, gifts are picked within 7 days.
-- Per brand override: programs.settings.expiry = {"invite_days": 14, "gift_days": 7}  (0 = no limit).
-- Mac: run on a test copy first. Check every "MAC CHECK" line against the live schema before go-live.

begin;

-- 1. Days for one brand. Reads programs.settings.expiry, falls back to 14 / 7.
create or replace function public.collabist_expiry_days(p uuid, kind text)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(
    case when (pr.settings->'expiry'->>kind) ~ '^\d+$' then (pr.settings->'expiry'->>kind)::int end,
    case kind when 'invite_days' then 14 when 'gift_days' then 7 end)
  from public.programs pr where pr.id = p
$$;
revoke all on function public.collabist_expiry_days(uuid, text) from public, anon;
grant execute on function public.collabist_expiry_days(uuid, text) to authenticated, service_role;

-- 2. Invites get an end date and a last-call marker.
alter table public.rep_invites
  add column if not exists expires_at timestamptz,
  add column if not exists last_call_at timestamptz;
create index if not exists rep_invites_expiring on public.rep_invites (expires_at) where claimed_at is null;

-- New invites: end date from the brand's setting (no end date when it's 0).
create or replace function public.collabist_invite_set_expiry()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if new.expires_at is null and new.claimed_at is null then
    n := public.collabist_expiry_days(new.program_id, 'invite_days');
    if n > 0 then new.expires_at := now() + make_interval(days => n); end if;
  end if;
  return new;
end $$;
drop trigger if exists collabist_invite_set_expiry on public.rep_invites;
create trigger collabist_invite_set_expiry before insert on public.rep_invites
  for each row execute function public.collabist_invite_set_expiry();

-- Backstop: an ended invite can't be claimed, whatever path tries it.
-- MAC CHECK: the sign-in claim (it claims invites on every sign-in, see change_email.sql) must ALSO get
-- "and (expires_at is null or expires_at > now())" in its WHERE, so it doesn't add the membership either.
-- This trigger only keeps claimed_at empty; it does not undo a membership another statement inserts.
create or replace function public.collabist_invite_block_expired_claim()
returns trigger language plpgsql set search_path = public as $$
begin
  if old.claimed_at is null and new.claimed_at is not null and old.expires_at is not null and old.expires_at <= now() then
    new.claimed_at := null;
  end if;
  return new;
end $$;
drop trigger if exists collabist_invite_block_expired_claim on public.rep_invites;
create trigger collabist_invite_block_expired_claim before update of claimed_at on public.rep_invites
  for each row execute function public.collabist_invite_block_expired_claim();

-- Reps already waiting get the full window from go-live (Connie: nothing expires the day it turns on).
-- Skips reps who answered "not this season" / "next season": their nudges already stopped.
update public.rep_invites i
   set expires_at = now() + make_interval(days => public.collabist_expiry_days(i.program_id, 'invite_days'))
 where i.claimed_at is null and i.expires_at is null and i.response is null
   and public.collabist_expiry_days(i.program_id, 'invite_days') > 0;

-- 3. Invite again: a fresh window and fresh nudges. Owner/admin of the brand only.
-- MAC CHECK: is_admin(program_id) is the helper the dismiss RPC uses; swap in whatever collabist_dismiss_invite checks.
create or replace function public.collabist_reinvite(p_invite uuid)
returns public.rep_invites language plpgsql security definer set search_path = public as $$
declare r public.rep_invites; n int;
begin
  select * into r from public.rep_invites where id = p_invite for update;
  if not found then raise exception 'That invite is gone.'; end if;
  if not public.is_admin(r.program_id) then raise exception 'Only the brand can invite again.'; end if;
  if r.claimed_at is not null then raise exception 'They already joined.'; end if;
  n := public.collabist_expiry_days(r.program_id, 'invite_days');
  update public.rep_invites
     set expires_at = case when n > 0 then now() + make_interval(days => n) end,
         nudge_count = 0, last_nudged_at = null, last_call_at = null, response = null, response_note = null
   where id = p_invite returning * into r;
  return r;
end $$;
revoke all on function public.collabist_reinvite(uuid) from public, anon;
grant execute on function public.collabist_reinvite(uuid) to authenticated;

-- 4. Gifts. Time to pick lives in the gift's rules as rules.pick_by (set by collabist-gifts 'offer').
-- MAC CHECK: find the table behind collabist_brand_gifts / collabist_my_gifts, and:
--   a) if its status has a CHECK constraint, add 'expired' to it;
--   b) add column expired_at timestamptz if missing;
--   c) confirm collabist_my_gifts and collabist_brand_gifts return rules (the web reads rules.pick_by) and expired rows;
--   d) confirm per-option limits count only chosen/ordered/shipped, so ended gifts free nothing and hold nothing.
-- Open offers at go-live get the full 7 days from now, plus a heads-up (collabist-gifts 'sweep' sends it once):
--   update <gifts table> set rules = coalesce(rules,'{}'::jsonb) || jsonb_build_object('pick_by',
--     to_char((now() + make_interval(days => public.collabist_expiry_days(program_id,'gift_days'))) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
--     'heads_up', true)
--   where status = 'offered' and not (rules ? 'pick_by') and public.collabist_expiry_days(program_id,'gift_days') > 0;

commit;

-- 5. Hourly sweep (after both functions are deployed). Same auth pattern as the existing collabist-email tick cron.
-- MAC CHECK: copy the headers/vault lookup from the collabist-email cron job rather than this placeholder.
-- select cron.schedule('collabist-expiry-sweep', '23 * * * *', $c$
--   select net.http_post(url := '<project>/functions/v1/collabist-gifts', body := '{"action":"sweep"}'::jsonb, headers := <same as email tick>);
--   select net.http_post(url := '<project>/functions/v1/collabist-email', body := '{"action":"last_call"}'::jsonb, headers := <same as email tick>);
-- $c$);
