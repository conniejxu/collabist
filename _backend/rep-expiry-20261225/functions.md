# Edge function changes (DRAFT, for the Mac's source of truth)

The cloud thread can't see the live function source, so these are specs, not patches. Mac: apply to
`functions/collabist-email` and `functions/collabist-gifts`, back up the deployed versions to ops_function_backups first.

## collabist-email
- `view` (invite.html): also return `expires_at` and `expired: expires_at <= now()`. invite.html already shows
  "This invite has ended" when expired, and "Your spot is held until <day>" otherwise.
- `respond` / `optin` / change email: refuse when expired with "This invite has ended. Reply to the email if you'd still like to join."
- `nudge`: skip expired invites (skipped reason "invite ended"). In the nudge template, add one line when expires_at is set:
  "Your spot is held until {{ends_on}}." ({{ends_on}} = e.g. "Friday, January 8", ET).
- New `last_call` (cron, service role): invites with claimed_at null, response null, last_call_at null,
  expires_at between now()+1 day and now()+2 days, not dismissed, brand email settings saved -> send the nudge
  template with heading "Last call" and the line "Your invite ends {{ends_on}}." Set last_call_at. Counts as a nudge
  (nudge_count + 1, last_nudged_at) but is allowed even at 5 nudges or inside the 3-day gap.
- Existing waiting invites: their first nudge after go-live carries the new end date, which is their heads-up.

## collabist-gifts
- `offer`: accept `pick_days` (int 0-60). If > 0, set `rules.pick_by` server-side to the end of that day in
  America/New_York (ignore the client's pick_by except as a fallback). 0 = no limit. If `pick_days` is missing
  (iPhone app today), use collabist_expiry_days(program_id, 'gift_days'). Push/notice text on offer:
  "Your {brand} gift is ready! Pick by {day}."
- `choose` (and `save_details` that place the order): if status = 'offered' and rules.pick_by <= now(), refuse with
  "This gift ended on {day} before it was picked. Message {brand} if you have questions." Status-check this BEFORE
  stock/limit checks.
- New `expire` (rep or owner of that gift; web calls it lazily on load, like `release`): if status = 'offered' and
  pick_by <= now() -> status 'expired', expired_at now(). Idempotent; no notice to the rep.
- New `sweep` (cron, service role, hourly):
  1. expire every offered gift past pick_by;
  2. reminder once: offered gifts with pick_by between now()+1 day and now()+2 days and no rules.reminded_at ->
     notice + push "Your {brand} gift ends {weekday}. Pick by then at thecollabist.app/gift.html", set rules.reminded_at;
  3. heads-up once for gifts the go-live backfill touched (rules.heads_up = true): notice + push
     "Your {brand} gift now has a pick-by date: {day}." then remove heads_up.
- Owner "Offer again" on the web calls `offer` again for that one rep with the same items and rules (minus pick_by).
  The old expired row stays as history.

## iPhone app (later build, TestFlight thread)
- Gifts list: hide offered gifts past pick_by from "Ready to choose", show "Pick by {day}" and an "Ended" row.
- Owner send-gift sheet: "Time to pick" picker (3, 7, 14 days, No limit), default from settings.expiry.gift_days.
- Until then: older apps still list an ended gift as offered, but `choose` refuses it with the message above.
