# Rep invite + gift time limits (Dec 25, 2026)

Connie asked that invites nobody accepts and welcome gifts nobody picks expire, so tardiness isn't rewarded.
She picked: invites end after 14 days, gifts after 7. One last reminder 2 days before. After that the invite can't
be used to join and the gift can't be claimed. Re-invite / Offer again stays her call. Reps already waiting get the
full window from go-live, with a heads-up. Each brand can change both in Settings > Time limits (0 = no limit).

NOTHING HERE IS LIVE. Go-live needs Connie's typed yes, in this order:
1. 1_up.sql on a test copy, then live (fix every "MAC CHECK" first). Undo: 2_down.sql.
2. collabist-email + collabist-gifts changes (functions.md). Backups first.
3. The hourly sweep cron (bottom of 1_up.sql).
4. Merge the web PR (conniejxu/collabist, expiry.js + small edits to index.html, email.js, gift.html, rep.js, invite.html).
   The web is safe to merge before 1-3: with no expires_at / pick_by data it shows nothing new, and
   "Invite again" says it's almost here.

Tested: 1_up.sql / 2_down.sql on local Postgres 16 with a stub schema (backfill, new-invite default, no-limit brand,
claim blocked after end, Invite again reopens, undo + reapply). Web: syntax + expiry.js helpers in node.
Not tested: anything against the live database, real emails, real gift claims.
