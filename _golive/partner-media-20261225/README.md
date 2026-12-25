# Partner media for The Collabist (Dec 25, 2026)

Brands a store carries (for Elise Galleria, its Shopify Collective suppliers) share their marketing photos and videos through a private link, and choose how the store may use each file: our social posts, our emails and website, or paid ads, with a credit, an optional "use until" date, and notes. The words they agreed to are saved with every file. Approved files feed The Contentist and the Monday EG sweep (intro Reels from real brand video).

Status: DRAFT. Nothing is live. Go-live phrase: "Make partner media live".

## Files
- backend/1_up.sql: tables partner_media_links, partner_media_tickets, partner_media; private bucket partner-media (500 MB a file, JPG/PNG/WebP/HEIC/MP4/MOV); partner RPCs keyed by the link (partner_media_page / _start / _commit / _change / _withdraw, callable by anon); owner RPCs (collabist_partner_media_links / _link_save / _link_off / _brand / _hide / _delete / _usable / _mine); storage policies (upload only to a path with an open 2-hour ticket; read and delete for the store's owners only). Owners get a "partner_media" notification when files come in or get withdrawn.
- backend/2_undo.sql: removes it all (copies links and files records to *_off_20261225 first; leaves the bucket).
- backend/tests/media.mjs: 58 database checks (PGlite). tests/web.mjs: 19 Chromium checks of the real web pages against the real SQL. Screens in screens/.
- Web: PR https://github.com/conniejxu/collabist/pull/83 (media.html partner page, partnermedia.js owner tab "Brand > Partner media", 3 hooks in index.html). Not merged.
- Collabist/PartnerMedia.swift: iPhone, iPad, and Mac owner screens (Brand row PartnerMediaRow, page BrandPartnerMediaView, file sheet, new-link sheet, "Stores using your media" for partner brands). Partners upload on the web page (the in-app button opens it).

## Terms partners agree to (saved per file)
"By sharing these files, {partner} confirms it owns them or has permission to share them, including from the photographer and anyone shown. {partner} allows {store} to use each file for the uses ticked, with the credit given, until the date set or until the file is withdrawn. Withdrawing stops new use; posts already published may stay up unless {partner} asks us to take them down. {store} will not sell or license the files to anyone else."
Optional listing-photo tick: "{partner} allows {store} to use the photos on its product listings in our store, our emails, and our organic social posts, with credit to {partner}."
Not legal advice; Connie may want a lawyer to read these before go-live.

## Go-live order (after Connie's OK)
1. Run presubmit-checklist.md.
2. Check the project's global upload size cap (Storage settings). If it is under 500 MB, videos above it fail; raise it or tell partners the real cap.
3. Dry run 1_up.sql in a transaction and roll back, then run it on the live Collabist project.
4. Check: collabist_partner_media_links answers for an owner; bucket partner-media exists and is private.
5. Merge PR 83 (web goes live on merge).
6. Next Collabist build through ~/Developer/_testflight/tf-upload.sh Collabist (TestFlight only, not submitted).
7. Make links for partner brands; sending them to brands is a separate yes (it's a message outside the project).

Undo: run 2_undo.sql; revert PR 83. The app row and web tab hide themselves again once the calls fail.

## For The Contentist and the Monday sweep
collabist_partner_media_usable(p, use, partner) returns only files that are not withdrawn, hidden, or past their date and that allow that use, with credit_line. Reels must use real brand video (kind = video). Always put the credit in the caption and follow the partner's notes (for example, "don't use the audio").
