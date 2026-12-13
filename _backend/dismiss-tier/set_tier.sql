-- Dec 13 fixes from the live dry run: lifetime brands only, skip reps who left, log tierup:<tier>.
-- The Collabist: owners set a rep's tier by hand (Dec 13, 2026). NOT LIVE until Connie OKs it.
-- Rules:
--  * Lifetime-tier brands (Fur Elise + Elise Galleria) share one tier, so the change applies to the
--    rep's active memberships on the account's lifetime brands only (not Hourist/Contentist). Season-tier brands change just that brand.
--  * Raising: the rep is notified like an automatic tier-up. Points keep counting, and they still
--    move up on their own if they earn a higher tier.
--  * Lowering: logs 'drop:<tier>' for each tier above the new one, the same marker a season-close drop
--    leaves, so collabist_tier_up won't promote them straight back. They can climb back at a season close.
--  * Season close (rw_close_season) treats a hand-set tier like any other: keep rules apply as usual.
-- Undo: drop function public.collabist_set_tier(uuid, uuid, text);  (tiers already set stay as set)

create or replace function public.collabist_set_tier(p uuid, rep uuid, new_tier text) returns text
language plpgsql security definer set search_path = public as $$
declare progs uuid[]; cur text; tiers jsonb := rw_settings(p)->'tiers'; t text; perks text;
begin
  if not coalesce(public.is_admin(p), false) then raise exception 'Only the brand owner can change tiers.'; end if;
  if not exists (select 1 from jsonb_array_elements(tiers) x where x->>'name' = new_tier) then
    raise exception 'That tier isn''t one of this brand''s tiers.'; end if;
  select tier into cur from memberships where program_id = p and rep_id = rep and status not in ('rotated', 'left');
  if not found then raise exception 'That rep isn''t on this brand''s team.'; end if;
  if coalesce(cur, '') = new_tier then return new_tier; end if;
  if coalesce(rw_tier_mode(p), 'season') = 'lifetime' then
    -- only the account's lifetime-tier brands share a tier (not The Hourist or The Contentist)
    select array_agg(x) into progs from rw_account_programs(p) x where coalesce(rw_tier_mode(x), 'season') = 'lifetime';
  else progs := array[p]; end if;
  update memberships set tier = new_tier where rep_id = rep and program_id = any(progs) and status not in ('rotated', 'left');
  if rw_tier_rank(p, new_tier) < rw_tier_rank(p, coalesce(cur, new_tier)) then
    for t in select x->>'name' from jsonb_array_elements(tiers) x where rw_tier_rank(p, x->>'name') > rw_tier_rank(p, new_tier) loop
      insert into collabist_notice_log (program_id, rep_id, key) values (p, rep, 'drop:' || t) on conflict do nothing;
    end loop;
  else
    -- raising clears any old drop marker for the tiers up to the new one
    delete from collabist_notice_log where rep_id = rep and program_id = any(progs) and key like 'drop:%'
      and rw_tier_rank(p, substr(key, 6)) <= rw_tier_rank(p, new_tier);
    if coalesce(rw_tier_mode(p), 'season') = 'lifetime' then
      insert into collabist_notice_log (program_id, rep_id, key) values (p, rep, 'tierup:' || new_tier) on conflict do nothing;
    end if;
    select x->>'perks' into perks from jsonb_array_elements(tiers) x where x->>'name' = new_tier;
    insert into notifications (user_id, program_id, kind, body) values (rep, p, 'tier_up',
      'You''re now ' || new_tier || '! Your new perks start today' || coalesce(': ' || lower(left(perks, 1)) || substr(perks, 2), '') || '.');
  end if;
  return new_tier;
end $$;
revoke all on function public.collabist_set_tier(uuid, uuid, text) from public, anon;
grant execute on function public.collabist_set_tier(uuid, uuid, text) to authenticated;
