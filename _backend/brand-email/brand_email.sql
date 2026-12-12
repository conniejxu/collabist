-- Brand emails to reps (The Collabist, Dec 2026).
-- A brand owner designs an email in the dashboard (Campaigns > Email), picks who gets it (whole team, a tier,
-- quiet reps, new reps, people they pick, or invited reps who haven't joined), and sends now, schedules it,
-- or sends a test to themselves. Sends go out from The Collabist's domain with the brand's name and the
-- brand's reply-to. Every email has a one-click unsubscribe; unsubscribes are per brand and always honored.
-- Brands can also connect Klaviyo or Mailchimp with their own API key: reps are synced there as contacts.
--
-- Owners read their own brand's rows directly (RLS) and edit drafts, templates, and their brand kit.
-- Sending, scheduling, unsubscribes, and integrations go through the collabist-email Edge Function.
-- API keys live in Supabase Vault; only the function (service role) can read them.
--
-- NOT RUN YET. Needs Connie's OK. Safe to re-run. Undo steps at the bottom.

create extension if not exists pgcrypto;

-- ------------------------------------------------------------------ brand kit (one per brand)
create table if not exists public.email_kits (
  program_id uuid primary key references public.programs on delete cascade,
  style jsonb not null default '{}'::jsonb,      -- logo, colors, fonts, corners (see email-kit.js KIT_KEYS)
  from_name text,                                -- shown as "<from_name> via The Collabist"; default brand name
  reply_to text,                                 -- where rep replies go; default the owner's email
  address text,                                  -- mailing address for the footer (CAN-SPAM); required before a real send
  social jsonb not null default '{}'::jsonb,     -- {instagram, tiktok, website}
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ saved designs
create table if not exists public.email_templates (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.programs on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  subject text not null default '' check (char_length(subject) <= 200),
  preheader text not null default '' check (char_length(preheader) <= 200),
  design jsonb not null default '{}'::jsonb,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists email_templates_program on public.email_templates (program_id, updated_at desc);

-- ------------------------------------------------------------------ emails (drafts, scheduled, sent)
create table if not exists public.email_campaigns (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.programs on delete cascade,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  template text,                                  -- starter it began from (for reporting only)
  subject text not null default '' check (char_length(subject) <= 200),
  preheader text not null default '' check (char_length(preheader) <= 200),
  design jsonb not null default '{}'::jsonb,
  audience jsonb not null default '{"kind":"team"}'::jsonb,  -- {kind: team|tier|quiet|new|people|invited, tier?, rep_ids?}
  status text not null default 'draft' check (status in ('draft','scheduled','sending','sent','failed','cancelled')),
  send_at timestamptz,
  started_at timestamptz,
  sent_at timestamptz,
  recipients int not null default 0,
  sent int not null default 0,
  failed int not null default 0,
  skipped int not null default 0,                 -- unsubscribed or no email
  error text,
  test_sent_at timestamptz,
  snapshot jsonb                                  -- what was sent: from, reply_to, address (kept for records)
);
create index if not exists email_campaigns_program on public.email_campaigns (program_id, created_at desc);
create index if not exists email_campaigns_due on public.email_campaigns (send_at) where status = 'scheduled';

-- One row per person per email. token = their unsubscribe link.
create table if not exists public.email_sends (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.email_campaigns on delete cascade,
  program_id uuid not null references public.programs on delete cascade,
  rep_id uuid,
  email text not null,
  first_name text,
  status text not null default 'queued' check (status in ('queued','sent','failed','skipped')),
  reason text,                                    -- skipped: unsubscribed | no_email ; failed: provider message
  provider_id text,
  token uuid not null unique default gen_random_uuid(),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (campaign_id, email)
);
create index if not exists email_sends_campaign on public.email_sends (campaign_id, status);

-- Per brand. Lowercased email. A rep who unsubscribes from one brand still hears from others.
create table if not exists public.email_unsubs (
  program_id uuid not null references public.programs on delete cascade,
  email text not null check (email = lower(email)),
  rep_id uuid,
  source text not null default 'link' check (source in ('link','one_click','brand','bounce','complaint')),
  created_at timestamptz not null default now(),
  primary key (program_id, email)
);

-- ------------------------------------------------------------------ Klaviyo / Mailchimp
create table if not exists public.email_integrations (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.programs on delete cascade,
  provider text not null check (provider in ('klaviyo','mailchimp')),
  secret_id uuid,                                 -- vault.secrets id; the key itself never leaves the function
  key_hint text,                                  -- last 4 characters, to show which key is connected
  account_name text,
  list_id text,                                   -- Klaviyo list / Mailchimp audience
  list_name text,
  settings jsonb not null default '{"auto":true,"left":"remove"}'::jsonb,  -- auto: daily sync; left: remove | keep
  status text not null default 'connected' check (status in ('connected','error','paused')),
  last_synced_at timestamptz,
  last_result jsonb,                              -- {added, updated, removed, skipped}
  last_error text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (program_id, provider)
);

-- ------------------------------------------------------------------ row level security
alter table public.email_kits enable row level security;
alter table public.email_templates enable row level security;
alter table public.email_campaigns enable row level security;
alter table public.email_sends enable row level security;
alter table public.email_unsubs enable row level security;
alter table public.email_integrations enable row level security;

drop policy if exists admin_all on public.email_kits;
create policy admin_all on public.email_kits for all using (is_admin(program_id)) with check (is_admin(program_id));
drop policy if exists admin_all on public.email_templates;
create policy admin_all on public.email_templates for all using (is_admin(program_id)) with check (is_admin(program_id));

-- Owners write drafts only. Scheduling, sending, and cancelling go through the function.
drop policy if exists admin_read on public.email_campaigns;
create policy admin_read on public.email_campaigns for select using (is_admin(program_id));
drop policy if exists admin_draft_ins on public.email_campaigns;
create policy admin_draft_ins on public.email_campaigns for insert with check (is_admin(program_id) and status = 'draft' and recipients = 0 and sent = 0);
drop policy if exists admin_draft_upd on public.email_campaigns;
create policy admin_draft_upd on public.email_campaigns for update using (is_admin(program_id) and status = 'draft') with check (is_admin(program_id) and status = 'draft' and sent = 0);
drop policy if exists admin_draft_del on public.email_campaigns;
create policy admin_draft_del on public.email_campaigns for delete using (is_admin(program_id) and status in ('draft','cancelled'));

drop policy if exists admin_read on public.email_sends;
create policy admin_read on public.email_sends for select using (is_admin(program_id));
drop policy if exists admin_read on public.email_unsubs;
create policy admin_read on public.email_unsubs for select using (is_admin(program_id));
drop policy if exists admin_read on public.email_integrations;
create policy admin_read on public.email_integrations for select using (is_admin(program_id));

-- Supabase's default privileges grant every new table to anon and authenticated; take that back, then grant only what's needed.
revoke all on public.email_kits, public.email_templates, public.email_campaigns, public.email_sends, public.email_unsubs, public.email_integrations from anon, authenticated;
grant select, insert, update, delete on public.email_kits, public.email_templates, public.email_campaigns to authenticated;
grant select on public.email_sends, public.email_unsubs to authenticated;
grant select (id, program_id, provider, key_hint, account_name, list_id, list_name, settings, status, last_synced_at, last_result, last_error, created_at, updated_at) on public.email_integrations to authenticated;
grant all on public.email_kits, public.email_templates, public.email_campaigns, public.email_sends, public.email_unsubs, public.email_integrations to service_role;

create or replace function public.email_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists email_kits_touch on public.email_kits;
create trigger email_kits_touch before update on public.email_kits for each row execute function public.email_touch();
drop trigger if exists email_templates_touch on public.email_templates;
create trigger email_templates_touch before update on public.email_templates for each row execute function public.email_touch();
drop trigger if exists email_campaigns_touch on public.email_campaigns;
create trigger email_campaigns_touch before update on public.email_campaigns for each row execute function public.email_touch();
drop trigger if exists email_integrations_touch on public.email_integrations;
create trigger email_integrations_touch before update on public.email_integrations for each row execute function public.email_touch();

-- ------------------------------------------------------------------ API keys in Vault (service role only)
create or replace function public.email_integration_set_key(p_id uuid, p_key text) returns void
language plpgsql security definer set search_path = public, vault as $$
declare sid uuid;
begin
  select secret_id into sid from public.email_integrations where id = p_id;
  if sid is null then
    sid := vault.create_secret(p_key, 'collabist_email_' || p_id::text, 'Collabist brand email integration key');
    update public.email_integrations set secret_id = sid where id = p_id;
  else
    perform vault.update_secret(sid, p_key);
  end if;
end $$;
create or replace function public.email_integration_key(p_id uuid) returns text
language sql security definer stable set search_path = public, vault as $$
  select s.decrypted_secret from vault.decrypted_secrets s join public.email_integrations i on i.secret_id = s.id where i.id = p_id
$$;
create or replace function public.email_integration_drop(p_id uuid) returns void
language plpgsql security definer set search_path = public, vault as $$
declare sid uuid;
begin
  select secret_id into sid from public.email_integrations where id = p_id;
  delete from public.email_integrations where id = p_id;
  if sid is not null then delete from vault.secrets where id = sid; end if;
end $$;
revoke all on function public.email_integration_set_key(uuid, text), public.email_integration_key(uuid), public.email_integration_drop(uuid) from public, anon, authenticated;
grant execute on function public.email_integration_set_key(uuid, text), public.email_integration_key(uuid), public.email_integration_drop(uuid) to service_role;

-- ------------------------------------------------------------------ logo and image uploads
-- Public bucket (images in emails must load for anyone). Owners write only under their brand's folder: <program_id>/...
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('email-assets', 'email-assets', true, 5242880, array['image/png','image/jpeg','image/webp','image/gif'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/png','image/jpeg','image/webp','image/gif'];
drop policy if exists email_assets_write on storage.objects;
create policy email_assets_write on storage.objects for insert to authenticated
  with check (bucket_id = 'email-assets' and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' and is_admin(((storage.foldername(name))[1])::uuid));
drop policy if exists email_assets_delete on storage.objects;
create policy email_assets_delete on storage.objects for delete to authenticated
  using (bucket_id = 'email-assets' and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' and is_admin(((storage.foldername(name))[1])::uuid));

-- ------------------------------------------------------------------ schedule
-- Every 5 minutes: send scheduled emails that are due. Daily: sync reps to connected Klaviyo / Mailchimp.
create extension if not exists pg_net;
create extension if not exists pg_cron;
select cron.unschedule('collabist-email-tick') where exists (select 1 from cron.job where jobname = 'collabist-email-tick');
select cron.schedule('collabist-email-tick', '*/5 * * * *',
  $c$ select net.http_post(url := 'https://bkrhwgffmqufqlpgsssj.supabase.co/functions/v1/collabist-email',
       headers := '{"Content-Type":"application/json"}'::jsonb, body := '{"action":"tick"}'::jsonb) $c$);
select cron.unschedule('collabist-email-sync') where exists (select 1 from cron.job where jobname = 'collabist-email-sync');
select cron.schedule('collabist-email-sync', '23 13 * * *',
  $c$ select net.http_post(url := 'https://bkrhwgffmqufqlpgsssj.supabase.co/functions/v1/collabist-email',
       headers := '{"Content-Type":"application/json"}'::jsonb, body := '{"action":"sync_all"}'::jsonb) $c$);


-- ------------------------------------------------------------------ nudges for invited reps who haven't joined
-- The brand taps Nudge on an invite (Reps > Invited). The rep gets the "Nudge to sign in" email (the brand can
-- restyle it in Email > Templates) with how to sign in, their code, and two polite answers:
-- "Not this season" (pass) and "Ask me next season" (defer). Answering stops nudges; the brand sees the answer.
-- When a new season starts, deferred reps go back to waiting and the brand gets a notice to nudge them again.
alter table public.rep_invites add column if not exists nudge_count int not null default 0;
alter table public.rep_invites add column if not exists last_nudged_at timestamptz;
alter table public.rep_invites add column if not exists response text;
alter table public.rep_invites add column if not exists responded_at timestamptz;
alter table public.rep_invites add column if not exists response_note text;
alter table public.rep_invites add column if not exists respond_token uuid default gen_random_uuid();
alter table public.rep_invites add column if not exists reask_season uuid;
update public.rep_invites set respond_token = gen_random_uuid() where respond_token is null;
do $$ begin
  alter table public.rep_invites add constraint rep_invites_response_check check (response in ('pass','defer'));
exception when duplicate_object then null; end $$;
create unique index if not exists rep_invites_respond_token on public.rep_invites (respond_token);

alter table public.email_kits add column if not exists nudge jsonb;          -- {subject, preheader, design}: the brand's own version
alter table public.email_sends alter column campaign_id drop not null;
alter table public.email_sends add column if not exists kind text not null default 'campaign';
alter table public.email_sends add column if not exists invite_id uuid;
create index if not exists email_sends_invite on public.email_sends (invite_id, created_at desc) where invite_id is not null;

-- ------------------------------------------------------------------ undo
-- alter table public.rep_invites drop column nudge_count, drop column last_nudged_at, drop column response, drop column responded_at, drop column response_note, drop column respond_token, drop column reask_season;
-- select cron.unschedule('collabist-email-tick'); select cron.unschedule('collabist-email-sync');
-- delete from vault.secrets where id in (select secret_id from public.email_integrations where secret_id is not null);
-- drop table public.email_sends, public.email_unsubs, public.email_campaigns, public.email_templates, public.email_integrations, public.email_kits;
-- drop function public.email_integration_set_key(uuid, text), public.email_integration_key(uuid), public.email_integration_drop(uuid), public.email_touch();
-- drop policy email_assets_write on storage.objects; drop policy email_assets_delete on storage.objects;  (bucket: empty it in the dashboard, then delete)
