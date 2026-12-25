-- Undo for 1_up.sql. Gifts: rules.pick_by keys are harmless once the function changes are reverted.
begin;
do $$ begin if to_regclass('cron.job') is not null then execute $q$select cron.unschedule(jobid) from cron.job where jobname = 'collabist-expiry-sweep'$q$; end if; end $$;
drop trigger if exists collabist_invite_set_expiry on public.rep_invites;
drop trigger if exists collabist_invite_block_expired_claim on public.rep_invites;
drop function if exists public.collabist_invite_set_expiry();
drop function if exists public.collabist_invite_block_expired_claim();
drop function if exists public.collabist_reinvite(uuid);
drop index if exists public.rep_invites_expiring;
alter table public.rep_invites drop column if exists expires_at, drop column if exists last_call_at;
drop function if exists public.collabist_expiry_days(uuid, text);
-- Gifts marked 'expired' by the sweep: set back to 'offered' if you want them claimable again.
-- update <gifts table> set status = 'offered', expired_at = null where status = 'expired';
commit;
