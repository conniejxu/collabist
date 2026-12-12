# Brand email to reps (The Collabist), Dec 12, 2026

Brands email their reps from the web dashboard (Campaigns > Email), customize designed templates, and can sync reps to
Klaviyo or Mailchimp. Invited reps who haven't signed in can be nudged (Reps tab), and they can answer
"Not this season" or "Ask me next season".

NOTHING IS LIVE. Nothing has been sent to anyone. Going live needs Connie's OK.

## Files
- Website (repo conniejxu/collabist, PR on branch claude/project-thread-2nkj3g): email-kit.js (templates + renderer, shared
  with the function), email.js (dashboard tab), unsubscribe.html, invite.html, index.html wiring, privacy.html lines.
- backend/brand_email.sql: tables, RLS, Vault key functions, email-assets bucket, cron (tick every 5 min, sync daily), nudge columns on rep_invites. Undo steps at the bottom.
- backend/functions/collabist-email/src.ts: the Edge Function source. index.ts is BUILT (build.sh pastes email-kit.js on top). Deploy index.ts.
- test/: local harness (Postgres 16 + PostgREST 12 + mocked auth/Resend/Klaviyo/Mailchimp). 76 of 76 backend checks pass; ui.js drives the real dashboard in Chromium.
- previews/: template renders and dashboard screenshots.

## Go-live steps (each needs Connie's OK)
1. CHECK planOk() in src.ts against collabist_plans.sql on the Mac (accounts columns were not visible from here).
2. Run backend/brand_email.sql in the Supabase SQL editor (project bkrhwgffmqufqlpgsssj). Needs Vault (on by default).
3. Deploy function collabist-email from index.ts with Verify JWT OFF. Uses existing secrets RESEND_API_KEY and COLLABIST_FROM.
4. Merge the website PR (Pages deploys it). Before step 2-3 the Email tab shows "almost here".
5. Test as the brand owner: settings (address), Send me a test, Klaviyo/Mailchimp connect with a test key, nudge a test invite.

## Decisions to confirm
- Plan gating: every paid plan (and house) gets everything; caps are 4 sends per brand per day and 5,000 people per send.
- Sender: "<Brand> via The Collabist <hello@thecollabist.app>", reply-to = brand's address (default: an owner's email).
- Mailchimp adds new reps as subscribed (status_if_new) and tags them "Collabist rep"; never deletes. Klaviyo adds to a list (no consent change).
- Push for nudges isn't possible: invited reps have no app sign-in yet, so there's no device to notify. Email only.
- iPhone app: rep side needs nothing (unsubscribe is by link). Brand composing on iPhone not built; web only.
