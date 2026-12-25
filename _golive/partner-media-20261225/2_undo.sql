-- Undo partner media. Links and files records are kept in *_off_20261225. Files in the partner-media bucket stay until
-- removed in the dashboard (Storage > partner-media).
begin;
drop policy if exists "partner media add" on storage.objects;
drop policy if exists "partner media read" on storage.objects;
drop policy if exists "partner media drop" on storage.objects;
create table public.partner_media_links_off_20261225 as select * from public.partner_media_links;
create table public.partner_media_off_20261225 as select * from public.partner_media;
alter table public.partner_media_links_off_20261225 enable row level security;
alter table public.partner_media_off_20261225 enable row level security;
revoke all on public.partner_media_links_off_20261225, public.partner_media_off_20261225 from public, anon, authenticated;
drop function if exists public.partner_media_page(uuid), public.partner_media_start(uuid, jsonb), public.partner_media_commit(uuid, jsonb, jsonb),
  public.partner_media_change(uuid, uuid, jsonb), public.partner_media_withdraw(uuid, uuid), public.partner_media_file_ticket(text), public.partner_media_file_owner(text),
  public.collabist_partner_media_links(uuid), public.collabist_partner_media_link_save(uuid, jsonb), public.collabist_partner_media_link_off(uuid, boolean),
  public.collabist_partner_media_brand(uuid), public.collabist_partner_media_hide(uuid, boolean), public.collabist_partner_media_delete(uuid),
  public.collabist_partner_media_usable(uuid, text, text), public.collabist_partner_media_mine(uuid),
  public.partner_media_json(public.partner_media), public.partner_media_state(public.partner_media), public.partner_media_rights(jsonb),
  public.partner_media_link_by_key(uuid), public.partner_media_listing_terms(text, text), public.partner_media_terms(text, text);
drop table public.partner_media;
drop table public.partner_media_tickets;
drop table public.partner_media_links;
commit;
