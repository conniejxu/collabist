-- Partner media: a brand we carry (for Elise Galleria, a Collective supplier) shares its marketing photos and videos
-- with us through a private link, and says how we may use each file. Approved files feed our own posts in The Contentist.
-- DRAFT, Dec 25, 2026. NOT LIVE. Run only after Connie's typed yes: "Make partner media live". Undo: 2_undo.sql
--
-- How it works
-- 1. An owner makes a link for a partner brand (name, Instagram handle). The link is thecollabist.app/media.html?k=<key>.
-- 2. The partner opens it, no account needed. They add photos and videos (or a Google Drive or Dropbox folder link),
--    tick how we may use them (organic social, paid ads, email and website), set a credit, an optional "use until" date,
--    and notes, and confirm they own the files or have permission. The exact wording they agreed to is saved with each file.
-- 3. Each upload first asks for tickets: one storage path per file, good for 2 hours. Storage only accepts a file at a
--    path with an open ticket, so the link's key never appears in a path and nobody can drop files anywhere else.
-- 4. Partners can change a file's uses or withdraw it at any time. Withdrawn and expired files drop out of new posts.
-- 5. A partner brand with its own Collabist account can be tied to the link; its owners then find the link in the app.
begin;
set local lock_timeout = '5s';

create table public.partner_media_links (
  id uuid primary key default gen_random_uuid(),
  key uuid not null unique default gen_random_uuid(),       -- the secret in the link
  program_id uuid not null references public.programs on delete cascade,   -- us (the store that uses the files)
  partner_name text not null check (length(partner_name) between 1 and 80),
  partner_handle text check (partner_handle ~ '^@?[A-Za-z0-9._]{1,30}$'),
  contact_email text check (contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  partner_program_id uuid references public.programs on delete set null, -- the partner's own Collabist brand, if any
  listing_ok_at timestamptz,                                 -- partner allowed listing photos for store, email, organic social
  listing_ok_text text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index partner_media_links_program on public.partner_media_links (program_id, created_at desc);
alter table public.partner_media_links enable row level security;
revoke all on public.partner_media_links from public, anon, authenticated;
grant select, insert, update, delete on public.partner_media_links to service_role;

create table public.partner_media_tickets (
  path text primary key,
  link_id uuid not null references public.partner_media_links on delete cascade,
  kind text not null check (kind in ('image', 'video')),
  expires_at timestamptz not null default now() + interval '2 hours',
  used_at timestamptz
);
alter table public.partner_media_tickets enable row level security;
revoke all on public.partner_media_tickets from public, anon, authenticated;
grant select, insert, update, delete on public.partner_media_tickets to service_role;

create table public.partner_media (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.programs on delete cascade,
  link_id uuid not null references public.partner_media_links on delete cascade,
  kind text not null check (kind in ('image', 'video', 'folder')),
  path text unique,                                          -- storage path (files); null for a folder link
  folder_url text check (folder_url ~ '^https://'),         -- a folder link instead of files
  name text check (length(name) <= 200),                     -- the file's own name
  w int, h int, bytes bigint, seconds numeric,
  use_social boolean not null default false,                 -- our organic posts, Reels, Stories
  use_ads boolean not null default false,                    -- paid ads
  use_email_web boolean not null default false,              -- our emails and website
  credit text check (length(credit) <= 60),                  -- "@furlou" or "Photo: Jane Doe"
  use_until date,
  notes text check (length(notes) <= 500),                   -- "Please don't use the audio"
  agreed_text text not null,                                 -- the words they agreed to, as shown
  agreed_at timestamptz not null default now(),
  uploaded_at timestamptz not null default now(),
  changed_at timestamptz,
  withdrawn_at timestamptz,
  hidden_at timestamptz,                                     -- we chose not to use it
  check ((kind = 'folder') = (folder_url is not null)), check ((kind = 'folder') = (path is null))
);
create index partner_media_program on public.partner_media (program_id, uploaded_at desc);
create index partner_media_link on public.partner_media (link_id, uploaded_at desc);
alter table public.partner_media enable row level security;
revoke all on public.partner_media from public, anon, authenticated;
grant select, insert, update, delete on public.partner_media to service_role;

-- Private bucket. 500 MB a file (the project's own upload cap applies if it is lower). Path: <program>/<link>/<uuid>.<ext>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('partner-media', 'partner-media', false, 524288000,
    array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'video/mp4', 'video/quicktime']);

-- The words a partner agrees to. Shown on the page and saved with every file, so we always know what was agreed.
create function public.partner_media_terms(us text, partner text) returns text language sql immutable as $$
  select 'By sharing these files, ' || partner || ' confirms it owns them or has permission to share them, including from '
    || 'the photographer and anyone shown. ' || partner || ' allows ' || us || ' to use each file for the uses ticked, with '
    || 'the credit given, until the date set or until the file is withdrawn. Withdrawing stops new use; posts already '
    || 'published may stay up unless ' || partner || ' asks us to take them down. ' || us || ' will not sell or license '
    || 'the files to anyone else.'
$$;
create function public.partner_media_listing_terms(us text, partner text) returns text language sql immutable as $$
  select partner || ' allows ' || us || ' to use the photos on its product listings in our store, our emails, and our '
    || 'organic social posts, with credit to ' || partner || '.'
$$;

create function public.partner_media_link_by_key(k uuid) returns public.partner_media_links language sql stable security definer set search_path = public as $$
  select * from partner_media_links where key = k and revoked_at is null
$$;

-- A file's state, the same everywhere: ok, expired, withdrawn, hidden.
create function public.partner_media_state(m public.partner_media) returns text language sql stable set search_path = public as $$
  select case when m.withdrawn_at is not null then 'withdrawn' when m.hidden_at is not null then 'hidden'
    when m.use_until is not null and m.use_until < (now() at time zone 'America/New_York')::date then 'expired' else 'ok' end
$$;

create function public.partner_media_json(m public.partner_media) returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('id', m.id, 'kind', m.kind, 'path', m.path, 'folder_url', m.folder_url, 'name', m.name,
    'w', m.w, 'h', m.h, 'bytes', m.bytes, 'seconds', m.seconds,
    'uses', jsonb_build_object('social', m.use_social, 'ads', m.use_ads, 'email_web', m.use_email_web),
    'credit', m.credit, 'use_until', m.use_until, 'notes', m.notes, 'uploaded_at', m.uploaded_at, 'changed_at', m.changed_at,
    'withdrawn_at', m.withdrawn_at, 'state', partner_media_state(m))
$$;

-- Checks and cleans one set of uses. r: {social, ads, email_web, credit, use_until, notes}
create function public.partner_media_rights(r jsonb) returns jsonb language plpgsql stable set search_path = public as $$
declare u date; c text := nullif(btrim(coalesce(r->>'credit', '')), ''); n text := nullif(btrim(coalesce(r->>'notes', '')), '');
begin
  if not (coalesce((r->>'social')::boolean, false) or coalesce((r->>'ads')::boolean, false) or coalesce((r->>'email_web')::boolean, false)) then
    raise exception 'Tick at least one way we may use these files.'; end if;
  begin u := nullif(r->>'use_until', '')::date; exception when others then raise exception 'Check the "use until" date.'; end;
  if u is not null and u < (now() at time zone 'America/New_York')::date then raise exception 'The "use until" date has already passed.'; end if;
  if length(c) > 60 then raise exception 'Keep the credit to 60 characters.'; end if;
  if length(n) > 500 then raise exception 'Keep the notes to 500 characters.'; end if;
  return jsonb_build_object('social', coalesce((r->>'social')::boolean, false), 'ads', coalesce((r->>'ads')::boolean, false),
    'email_web', coalesce((r->>'email_web')::boolean, false), 'credit', c, 'use_until', u, 'notes', n);
end $$;

-- ---------- Partner (anyone holding the link) ----------

-- What the partner page shows: who it's for, the words to agree to, and what they already shared.
create function public.partner_media_page(k uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare l partner_media_links := partner_media_link_by_key(k); us text;
begin
  if l.id is null then return null; end if;
  select name into us from programs where id = l.program_id;
  return jsonb_build_object('partner', l.partner_name, 'handle', l.partner_handle, 'brand', us,
    'terms', partner_media_terms(us, l.partner_name), 'listing_terms', partner_media_listing_terms(us, l.partner_name),
    'listing_ok', l.listing_ok_at is not null,
    'files', coalesce((select jsonb_agg(partner_media_json(m) order by m.uploaded_at desc)
      from partner_media m where m.link_id = l.id), '[]'));
end $$;

-- Up to 30 upload tickets at a time. files: [{ext: jpg|jpeg|png|webp|heic|mp4|mov}] -> [{path, kind}]
create function public.partner_media_start(k uuid, files jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare l partner_media_links := partner_media_link_by_key(k); x jsonb; e text; p text; out jsonb := '[]'; n int;
begin
  if l.id is null then raise exception 'This link no longer works. Ask us for a new one.'; end if;
  if jsonb_typeof(files) <> 'array' or jsonb_array_length(files) = 0 then raise exception 'Add at least one file.'; end if;
  if jsonb_array_length(files) > 30 then raise exception 'Add up to 30 files at a time.'; end if;
  delete from partner_media_tickets where used_at is null and expires_at < now() - interval '1 day';
  select count(*) into n from partner_media_tickets where link_id = l.id and used_at is null and expires_at > now();
  if n + jsonb_array_length(files) > 90 then raise exception 'Finish the files you started before adding more.'; end if;
  for x in select * from jsonb_array_elements(files) loop
    e := lower(coalesce(x->>'ext', ''));
    if e = 'jpeg' then e := 'jpg'; end if;
    if e not in ('jpg', 'png', 'webp', 'heic', 'mp4', 'mov') then raise exception 'Photos can be JPG, PNG, WebP, or HEIC, and videos MP4 or MOV.'; end if;
    p := l.program_id || '/' || l.id || '/' || gen_random_uuid() || '.' || e;
    insert into partner_media_tickets (path, link_id, kind) values (p, l.id, case when e in ('mp4', 'mov') then 'video' else 'image' end);
    out := out || jsonb_build_object('path', p, 'kind', case when e in ('mp4', 'mov') then 'video' else 'image' end);
  end loop;
  update partner_media_links set last_used_at = now() where id = l.id;
  return out;
end $$;

-- Save uploaded files (and/or a folder link) with their uses. items: [{path, name, w, h, bytes, seconds}]
-- r: {social, ads, email_web, credit, use_until, notes, folder_url, agreed: true, listing_ok}
create function public.partner_media_commit(k uuid, items jsonb, r jsonb) returns int language plpgsql security definer set search_path = public as $$
declare l partner_media_links := partner_media_link_by_key(k); us text; v jsonb; x jsonb; t partner_media_tickets; n int := 0;
  f text := nullif(btrim(coalesce(r->>'folder_url', '')), ''); terms text; owner record;
begin
  if l.id is null then raise exception 'This link no longer works. Ask us for a new one.'; end if;
  if not coalesce((r->>'agreed')::boolean, false) then raise exception 'Please confirm you own these files or have permission to share them.'; end if;
  v := partner_media_rights(r);
  if jsonb_typeof(coalesce(items, '[]')) <> 'array' then raise exception 'Add at least one file.'; end if;
  if jsonb_array_length(coalesce(items, '[]')) = 0 and f is null then raise exception 'Add at least one file or a folder link.'; end if;
  if f is not null and f !~* '^https://([a-z0-9-]+\.)*(drive\.google\.com|dropbox\.com|box\.com|icloud\.com|wetransfer\.com|we\.tl)/' then
    raise exception 'Folder links can be from Google Drive, Dropbox, Box, iCloud, or WeTransfer, and start with https://'; end if;
  select name into us from programs where id = l.program_id;
  terms := partner_media_terms(us, l.partner_name);
  for x in select * from jsonb_array_elements(coalesce(items, '[]')) loop
    select * into t from partner_media_tickets where path = x->>'path' and link_id = l.id for update;
    if t.path is null or t.used_at is not null or t.expires_at < now() then raise exception 'One of the files took too long. Add it again.'; end if;
    if not exists (select 1 from storage.objects where bucket_id = 'partner-media' and name = t.path) then
      raise exception 'One of the files didn''t finish uploading. Add it again.'; end if;
    update partner_media_tickets set used_at = now() where path = t.path;
    insert into partner_media (program_id, link_id, kind, path, name, w, h, bytes, seconds, use_social, use_ads, use_email_web, credit, use_until, notes, agreed_text)
      values (l.program_id, l.id, t.kind, t.path, left(nullif(btrim(coalesce(x->>'name', '')), ''), 200),
        nullif(x->>'w', '')::int, nullif(x->>'h', '')::int, nullif(x->>'bytes', '')::bigint, nullif(x->>'seconds', '')::numeric,
        (v->>'social')::boolean, (v->>'ads')::boolean, (v->>'email_web')::boolean, v->>'credit', (v->>'use_until')::date, v->>'notes', terms);
    n := n + 1;
  end loop;
  if f is not null then
    insert into partner_media (program_id, link_id, kind, folder_url, name, use_social, use_ads, use_email_web, credit, use_until, notes, agreed_text)
      values (l.program_id, l.id, 'folder', f, 'Folder link', (v->>'social')::boolean, (v->>'ads')::boolean, (v->>'email_web')::boolean,
        v->>'credit', (v->>'use_until')::date, v->>'notes', terms);
    n := n + 1;
  end if;
  if coalesce((r->>'listing_ok')::boolean, false) and l.listing_ok_at is null then
    update partner_media_links set listing_ok_at = now(), listing_ok_text = partner_media_listing_terms(us, l.partner_name) where id = l.id;
  end if;
  update partner_media_links set last_used_at = now() where id = l.id;
  -- Tell our owners.
  insert into notifications (user_id, program_id, kind, body)
    select a.user_id, l.program_id, 'partner_media', l.partner_name || ' shared ' || n || case when n = 1 then ' file' else ' files' end
      || ' with you. See them in Partner media.'
    from account_admins a join programs p on p.account_id = a.account_id where p.id = l.program_id;
  return n;
end $$;

-- Change one file's uses (all of them at once), or withdraw it.
create function public.partner_media_change(k uuid, mid uuid, r jsonb) returns void language plpgsql security definer set search_path = public as $$
declare l partner_media_links := partner_media_link_by_key(k); v jsonb;
begin
  if l.id is null then raise exception 'This link no longer works. Ask us for a new one.'; end if;
  if not exists (select 1 from partner_media where id = mid and link_id = l.id and withdrawn_at is null) then raise exception 'That file isn''t here anymore.'; end if;
  v := partner_media_rights(r);
  update partner_media set use_social = (v->>'social')::boolean, use_ads = (v->>'ads')::boolean, use_email_web = (v->>'email_web')::boolean,
    credit = v->>'credit', use_until = (v->>'use_until')::date, notes = v->>'notes', changed_at = now() where id = mid;
end $$;

create function public.partner_media_withdraw(k uuid, mid uuid) returns void language plpgsql security definer set search_path = public as $$
declare l partner_media_links := partner_media_link_by_key(k); m partner_media; owner record;
begin
  if l.id is null then raise exception 'This link no longer works. Ask us for a new one.'; end if;
  update partner_media set withdrawn_at = now() where id = mid and link_id = l.id and withdrawn_at is null returning * into m;
  if m.id is null then raise exception 'That file isn''t here anymore.'; end if;
  insert into notifications (user_id, program_id, kind, body)
    select a.user_id, l.program_id, 'partner_media', l.partner_name || ' withdrew ' || coalesce(m.name, 'a file')
      || '. Please don''t use it in new posts.'
    from account_admins a join programs p on p.account_id = a.account_id where p.id = l.program_id;
end $$;

-- ---------- Owners (the store using the files) ----------

create function public.collabist_partner_media_links(p uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin(p) then raise exception 'not allowed'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'key', l.key, 'partner_name', l.partner_name, 'partner_handle', l.partner_handle,
      'contact_email', l.contact_email, 'partner_program_id', l.partner_program_id, 'listing_ok', l.listing_ok_at is not null,
      'listing_ok_at', l.listing_ok_at, 'created_at', l.created_at, 'last_used_at', l.last_used_at,
      'files', (select count(*) from partner_media m where m.link_id = l.id and m.kind <> 'folder')::int,
      'folders', (select count(*) from partner_media m where m.link_id = l.id and m.kind = 'folder')::int,
      'usable', (select count(*) from partner_media m where m.link_id = l.id and partner_media_state(m) = 'ok')::int)
    order by l.partner_name) from partner_media_links l where l.program_id = p and l.revoked_at is null), '[]');
end $$;

-- Make or edit a link. x: {id?, partner_name, partner_handle, contact_email, partner_program_id}
create function public.collabist_partner_media_link_save(p uuid, x jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare lid uuid := nullif(x->>'id', '')::uuid; nm text := nullif(btrim(coalesce(x->>'partner_name', '')), '');
  hd text := nullif(btrim(coalesce(x->>'partner_handle', '')), ''); em text := nullif(lower(btrim(coalesce(x->>'contact_email', ''))), '');
  pp uuid := nullif(x->>'partner_program_id', '')::uuid; l partner_media_links;
begin
  if not is_admin(p) then raise exception 'not allowed'; end if;
  perform collabist_require_plan(p);
  if nm is null then raise exception 'Add the brand''s name.'; end if;
  if length(nm) > 80 then raise exception 'Keep the name to 80 characters.'; end if;
  if hd is not null and hd !~ '^@?[A-Za-z0-9._]{1,30}$' then raise exception 'Check the Instagram handle.'; end if;
  if hd is not null and hd !~ '^@' then hd := '@' || hd; end if;
  if em is not null and em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Check the email address.'; end if;
  if pp = p then pp := null; end if;
  if pp is not null and not exists (select 1 from programs where id = pp) then raise exception 'We couldn''t find that brand on The Collabist.'; end if;
  if lid is null then
    if exists (select 1 from partner_media_links where program_id = p and revoked_at is null and lower(partner_name) = lower(nm)) then
      raise exception '% already has a link. Copy it from the list.', nm; end if;
    insert into partner_media_links (program_id, partner_name, partner_handle, contact_email, partner_program_id)
      values (p, nm, hd, em, pp) returning * into l;
  else
    update partner_media_links set partner_name = nm, partner_handle = hd, contact_email = em, partner_program_id = pp
      where id = lid and program_id = p and revoked_at is null returning * into l;
    if l.id is null then raise exception 'not allowed'; end if;
  end if;
  return jsonb_build_object('id', l.id, 'key', l.key);
end $$;

-- Turn a link off. new_key = true gives the same partner a fresh link instead (their files stay).
create function public.collabist_partner_media_link_off(lid uuid, new_key boolean default false) returns uuid language plpgsql security definer set search_path = public as $$
declare l partner_media_links;
begin
  select * into l from partner_media_links where id = lid and revoked_at is null;
  if l.id is null or not is_admin(l.program_id) then raise exception 'not allowed'; end if;
  if new_key then update partner_media_links set key = gen_random_uuid() where id = lid returning key into l.key; return l.key; end if;
  update partner_media_links set revoked_at = now() where id = lid;
  return null;
end $$;

-- Everything partners shared with us. Newest first.
create function public.collabist_partner_media_brand(p uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin(p) then raise exception 'not allowed'; end if;
  return coalesce((select jsonb_agg(partner_media_json(m) || jsonb_build_object('partner', l.partner_name, 'handle', l.partner_handle,
      'link_id', l.id, 'agreed_text', m.agreed_text, 'agreed_at', m.agreed_at, 'hidden_at', m.hidden_at) order by m.uploaded_at desc)
    from partner_media m join partner_media_links l on l.id = m.link_id where m.program_id = p), '[]');
end $$;

-- Hide a file from our own use (or bring it back).
create function public.collabist_partner_media_hide(mid uuid, hide boolean) returns void language plpgsql security definer set search_path = public as $$
declare m partner_media;
begin
  select * into m from partner_media where id = mid;
  if m.id is null or not is_admin(m.program_id) then raise exception 'not allowed'; end if;
  update partner_media set hidden_at = case when hide then now() end where id = mid;
end $$;

-- Delete a file for good. Returns the storage path so the app can remove it.
create function public.collabist_partner_media_delete(mid uuid) returns text language plpgsql security definer set search_path = public as $$
declare m partner_media;
begin
  select * into m from partner_media where id = mid;
  if m.id is null or not is_admin(m.program_id) then raise exception 'not allowed'; end if;
  delete from partner_media where id = mid;
  return m.path;
end $$;

-- What we may use today for one purpose: social, ads, or email_web. For The Contentist's picker and the Monday sweep.
create function public.collabist_partner_media_usable(p uuid, use text default 'social', partner text default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin(p) then raise exception 'not allowed'; end if;
  if use not in ('social', 'ads', 'email_web') then raise exception 'not allowed'; end if;
  return coalesce((select jsonb_agg(partner_media_json(m) || jsonb_build_object('partner', l.partner_name, 'handle', l.partner_handle,
      'credit_line', coalesce(m.credit, l.partner_handle, l.partner_name)) order by m.uploaded_at desc)
    from partner_media m join partner_media_links l on l.id = m.link_id
    where m.program_id = p and m.kind <> 'folder' and partner_media_state(m) = 'ok'
      and case use when 'social' then m.use_social when 'ads' then m.use_ads else m.use_email_web end
      and (partner is null or lower(l.partner_name) = lower(partner))), '[]');
end $$;

-- ---------- Partner brands with their own Collabist account ----------
-- Links other stores made for this brand, so its owners can open them from the app.
create function public.collabist_partner_media_mine(p uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin(p) then raise exception 'not allowed'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('key', l.key, 'store', pr.name,
      'files', (select count(*) from partner_media m where m.link_id = l.id and m.withdrawn_at is null)::int) order by pr.name)
    from partner_media_links l join programs pr on pr.id = l.program_id where l.partner_program_id = p and l.revoked_at is null), '[]');
end $$;

-- ---------- Files ----------
-- Uploads: only to a path with an open ticket (anyone with the link can get one). Reads and deletes: our owners only.
create function public.partner_media_file_ticket(n text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from partner_media_tickets t join partner_media_links l on l.id = t.link_id
    where t.path = n and t.used_at is null and t.expires_at > now() and l.revoked_at is null)
$$;
create function public.partner_media_file_owner(n text) returns boolean language sql stable security definer set search_path = public as $$
  select n ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|heic|mp4|mov)$' and is_admin(split_part(n, '/', 1)::uuid)
$$;
create policy "partner media add" on storage.objects for insert to anon, authenticated
  with check (case when bucket_id = 'partner-media' then public.partner_media_file_ticket(name) else false end);
create policy "partner media read" on storage.objects for select to authenticated
  using (case when bucket_id = 'partner-media' then public.partner_media_file_owner(name) else false end);
create policy "partner media drop" on storage.objects for delete to authenticated
  using (case when bucket_id = 'partner-media' then public.partner_media_file_owner(name) else false end);

revoke all on function public.partner_media_link_by_key(uuid), public.partner_media_state(public.partner_media), public.partner_media_json(public.partner_media),
  public.partner_media_rights(jsonb) from public, anon, authenticated;
revoke all on function public.partner_media_page(uuid), public.partner_media_start(uuid, jsonb), public.partner_media_commit(uuid, jsonb, jsonb),
  public.partner_media_change(uuid, uuid, jsonb), public.partner_media_withdraw(uuid, uuid), public.partner_media_file_ticket(text),
  public.collabist_partner_media_links(uuid), public.collabist_partner_media_link_save(uuid, jsonb), public.collabist_partner_media_link_off(uuid, boolean),
  public.collabist_partner_media_brand(uuid), public.collabist_partner_media_hide(uuid, boolean), public.collabist_partner_media_delete(uuid),
  public.collabist_partner_media_usable(uuid, text, text), public.collabist_partner_media_mine(uuid), public.partner_media_file_owner(text) from public;
grant execute on function public.partner_media_page(uuid), public.partner_media_start(uuid, jsonb), public.partner_media_commit(uuid, jsonb, jsonb),
  public.partner_media_change(uuid, uuid, jsonb), public.partner_media_withdraw(uuid, uuid), public.partner_media_file_ticket(text) to anon, authenticated;
grant execute on function public.collabist_partner_media_links(uuid), public.collabist_partner_media_link_save(uuid, jsonb), public.collabist_partner_media_link_off(uuid, boolean),
  public.collabist_partner_media_brand(uuid), public.collabist_partner_media_hide(uuid, boolean), public.collabist_partner_media_delete(uuid),
  public.collabist_partner_media_usable(uuid, text, text), public.collabist_partner_media_mine(uuid), public.partner_media_file_owner(text) to authenticated;
commit;
