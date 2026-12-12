// deno-lint-ignore-file no-explicit-any
// Brand emails to reps + Klaviyo / Mailchimp sync (backend/brand_email.sql).
// The design renderer (email-kit.js from the website repo) is pasted above this line by build.sh,
// so the dashboard preview and the real email come from the same code.
//
// Brand owners (Authorization: Bearer <user JWT>):
//   {action:"count", program_id, audience}          how many people an audience reaches (and who is skipped)
//   {action:"test", id}                             send the draft to the signed-in owner only
//   {action:"send", id}                             send a draft now
//   {action:"schedule", id, send_at} | {action:"unschedule", id} | {action:"cancel", id}
//   {action:"unsub", program_id, email}             the brand marks someone as unsubscribed
//   {action:"connect", program_id, provider, key}   check a Klaviyo / Mailchimp key, store it in Vault, list audiences
//   {action:"lists", id}                            audiences in the connected account
//   {action:"pick_list", id, list_id | create_name} choose (or for Klaviyo, create) where reps go
//   {action:"sync", id} | {action:"settings", id, settings} | {action:"disconnect", id}
// Reps (no account; the token in their email is the check):
//   {action:"unsub_info", t} | {action:"unsubscribe", t} | {action:"resubscribe", t}
//   POST ?u=<token> with List-Unsubscribe=One-Click   (Gmail / Apple Mail one-click unsubscribe)
// Cron: {action:"tick"} sends scheduled emails that are due; {action:"sync_all"} daily integration sync.
//
// Deploy with Verify JWT OFF (unsubscribe links and cron have no user); owner actions check the user themselves.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const SITE = "https://thecollabist.app";
const APP_LINK = "https://apps.apple.com/app/id6843147248";
const MAX_PER_DAY = 4;          // real sends per brand per day (tests don't count)
const MAX_RECIPIENTS = 5000;
const KLAVIYO_REV = "2024-10-15";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const key = (kind: "PUBLISHABLE" | "SECRET") => {
  try { const d = JSON.parse(Deno.env.get(`SUPABASE_${kind}_KEYS`) ?? "{}"); const k = d.default ?? Object.values(d)[0]; if (k) return String(k); } catch { /* fall back */ }
  return Deno.env.get(kind === "SECRET" ? "SUPABASE_SERVICE_ROLE_KEY" : "SUPABASE_ANON_KEY")!;
};
const URL_ = Deno.env.get("SUPABASE_URL")!;
const db = createClient(URL_, key("SECRET"), { auth: { persistSession: false } });
class Oops extends Error {}
const K = (globalThis as any).CBEmail;

const str = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const isUuid = (s: unknown) => /^[0-9a-f-]{36}$/i.test(String(s ?? ""));
const okEmail = (e: unknown) => /^[^\s@<>",]+@[^\s@<>",]+\.[a-z]{2,}$/i.test(String(e ?? "").trim());
const lower = (e: unknown) => String(e ?? "").trim().toLowerCase();
const handle = (h: unknown) => { const x = String(h ?? "").trim().replace(/^@/, ""); return x ? "@" + x : ""; };

// ---------------------------------------------------------------- brands and plans
async function program(id: string) {
  const { data: p } = await db.from("programs").select("id, name, account_id, instagram_handle, settings").eq("id", id).maybeSingle();
  if (!p) throw new Oops("Brand not found.");
  return p;
}
async function isAdmin(userId: string, p: any) {
  const { data } = await db.from("account_admins").select("user_id").eq("account_id", p.account_id).eq("user_id", userId).maybeSingle();
  return !!data;
}
// Brand plans (collabist_plans.sql): house and paid plans send; a lapsed plan can still read history and test.
// CHECK against the live accounts columns before deploying (written without access to collabist_plans.sql).
async function planOk(p: any) {
  const { data: a } = await db.from("accounts").select("*").eq("id", p.account_id).maybeSingle();
  if (!a) return false;
  const plan = String(a.plan ?? "").toLowerCase();
  if (plan === "house") return true;
  if (!["studio", "growth", "scale", "trial"].includes(plan)) return false;
  for (const k of ["plan_status", "subscription_status", "status"]) if (a[k] && /lapsed|expired|cancel|past_due|paused/i.test(String(a[k]))) return false;
  for (const k of ["plan_ends_at", "trial_ends_at", "paid_through", "expires_at"]) if (a[k] && new Date(a[k]).getTime() < Date.now() - 3 * 86400_000) return false;
  return true;
}
async function kit(pid: string) {
  const { data } = await db.from("email_kits").select("*").eq("program_id", pid).maybeSingle();
  return data ?? { style: {}, social: {} };
}
async function ownerEmails(p: any): Promise<string[]> {
  const { data: admins } = await db.from("account_admins").select("user_id").eq("account_id", p.account_id);
  const out: string[] = [];
  for (const a of admins ?? []) { const { data } = await db.auth.admin.getUserById(a.user_id); if (data?.user?.email) out.push(data.user.email); }
  return out;
}
async function notifyOwners(p: any, body: string) {
  const { data: admins } = await db.from("account_admins").select("user_id").eq("account_id", p.account_id);
  for (const a of admins ?? []) await db.from("notifications").insert({ user_id: a.user_id, program_id: p.id, kind: "email", body });
}

// ---------------------------------------------------------------- who gets it
type Person = { rep_id: string | null; email: string; vars: Record<string, string> };
function tierOf(p: any, pts: number) {
  const tiers = (p.settings?.tiers as any[]) || [{ name: "Rising", min: 0 }, { name: "Insider", min: 600 }, { name: "Icon", min: 1500 }];
  let t = tiers[0]; for (const x of tiers) if (pts >= Number(x.min ?? 0)) t = x; return String(t?.name ?? "");
}
async function team(p: any): Promise<Person[]> {
  const { data: mem } = await db.from("memberships").select("rep_id, status, joined_on, discount_code, referral_link").eq("program_id", p.id).eq("status", "active");
  const ids = (mem ?? []).map((m: any) => m.rep_id);
  if (!ids.length) return [];
  const chunks = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
  const reps: any[] = [], priv: any[] = [], dogs: any[] = [], pts: any[] = [];
  for (const c of chunks(ids, 200)) {
    const [r, pr, d, pt] = await Promise.all([
      db.from("reps").select("id, first_name, last_initial, handle").in("id", c),
      db.from("rep_private").select("rep_id, email").in("rep_id", c),
      db.from("dogs").select("rep_id, name").in("rep_id", c),
      db.from("rep_points").select("rep_id, points").eq("program_id", p.id).in("rep_id", c),
    ]);
    reps.push(...(r.data ?? [])); priv.push(...(pr.data ?? [])); dogs.push(...(d.data ?? [])); pts.push(...(pt.data ?? []));
  }
  const R = new Map(reps.map((x) => [x.id, x])), E = new Map(priv.map((x) => [x.rep_id, x.email])), D = new Map<string, string>(), P = new Map<string, number>();
  for (const d of dogs) if (!D.has(d.rep_id)) D.set(d.rep_id, d.name);
  for (const x of pts) P.set(x.rep_id, (P.get(x.rep_id) ?? 0) + Number(x.points ?? 0));
  return (mem ?? []).map((m: any) => {
    const r = R.get(m.rep_id) ?? {}, points = P.get(m.rep_id) ?? 0;
    return { rep_id: m.rep_id, email: lower(E.get(m.rep_id)), joined_on: m.joined_on, points,
      vars: { first_name: r.first_name ?? "", last_initial: r.last_initial ?? "", brand: p.name, code: m.discount_code ?? "", link: m.referral_link ?? "",
        points: String(points), tier: tierOf(p, points), dog_name: D.get(m.rep_id) ?? "", handle: handle(r.handle), brand_handle: handle(p.instagram_handle), app_link: APP_LINK } } as any;
  });
}
async function audience(p: any, aud: any): Promise<{ people: Person[]; skipped: { email: string; rep_id: string | null; reason: string; first_name: string }[] }> {
  const kind = String(aud?.kind ?? "team");
  let people: any[] = [];
  if (kind === "invited") {
    const { data } = await db.from("rep_invites").select("*").eq("program_id", p.id).is("claimed_at", null);
    people = (data ?? []).map((i: any) => ({ rep_id: null, email: lower(i.email),
      vars: { first_name: i.first_name ?? "", last_initial: i.last_initial ?? "", brand: p.name, code: i.discount_code ?? "", link: "", points: "0", tier: tierOf(p, 0), dog_name: "", handle: handle(i.handle), brand_handle: handle(p.instagram_handle), app_link: APP_LINK } }));
  } else {
    people = await team(p);
    if (kind === "tier") people = people.filter((x) => x.vars.tier === String(aud.tier ?? ""));
    else if (kind === "new") { const since = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10); people = people.filter((x) => (x.joined_on ?? "") >= since); }
    else if (kind === "people") { const want = new Set((Array.isArray(aud.rep_ids) ? aud.rep_ids : []).filter(isUuid)); people = people.filter((x) => want.has(x.rep_id)); }
    else if (kind === "quiet") {
      const month = new Date().toISOString().slice(0, 7);
      const { data: subs } = await db.from("submissions").select("rep_id").eq("program_id", p.id).eq("status", "approved").in("type", ["reel", "carousel"]).gte("posted_on", month + "-01");
      const posted = new Set((subs ?? []).map((s: any) => s.rep_id));
      people = people.filter((x) => !posted.has(x.rep_id));
    }
  }
  const { data: un } = await db.from("email_unsubs").select("email").eq("program_id", p.id);
  const gone = new Set((un ?? []).map((u: any) => u.email));
  const seen = new Set<string>(), keep: Person[] = [], skipped: any[] = [];
  for (const x of people) {
    if (!okEmail(x.email)) { skipped.push({ email: x.email || "(no email)", rep_id: x.rep_id, reason: "no_email", first_name: x.vars.first_name }); continue; }
    if (seen.has(x.email)) continue; seen.add(x.email);
    if (gone.has(x.email)) { skipped.push({ email: x.email, rep_id: x.rep_id, reason: "unsubscribed", first_name: x.vars.first_name }); continue; }
    keep.push({ rep_id: x.rep_id, email: x.email, vars: x.vars });
  }
  return { people: keep, skipped };
}

// ---------------------------------------------------------------- sending (Resend)
function sender(p: any, k: any) {
  const base = Deno.env.get("COLLABIST_FROM") ?? "The Collabist <hello@thecollabist.app>";
  const addr = (base.match(/<([^>]+)>/) ?? [])[1] ?? base;
  const name = String(k.from_name || p.name).replace(/[<>"\\\r\n]/g, "").slice(0, 60);
  return `${name} via The Collabist <${addr}>`;
}
function build(c: any, p: any, k: any, vars: Record<string, string>, token: string | null, reason?: string) {
  const unsub = token ? `${SITE}/unsubscribe.html?t=${token}` : `${SITE}/unsubscribe.html`;
  const design = { style: { ...(c.design?.style ?? {}) }, blocks: c.design?.blocks ?? [] };
  const { html, text } = K.render(design, { vars, unsubscribeUrl: unsub, address: k.address ?? "", preheader: c.preheader, subject: c.subject, reason });
  const subject = K.mergeText(c.subject, vars).replace(/[\r\n]+/g, " ").slice(0, 200) || p.name;
  const headers: Record<string, string> = token ? {
    "List-Unsubscribe": `<${URL_}/functions/v1/collabist-email?u=${token}>, <mailto:hello@thecollabist.app?subject=unsubscribe%20${token}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  } : {};
  return { subject, html, text, headers };
}
async function resendBatch(items: any[], idem: string) {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) throw new Oops("Email sending isn't set up yet.");
  const r = await fetch("https://api.resend.com/emails/batch", { method: "POST", headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": idem }, body: JSON.stringify(items) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, error: String(j?.message ?? j?.error ?? r.status).slice(0, 300), ids: [] as string[] };
  return { ok: true, ids: (j?.data ?? []).map((x: any) => x.id) as string[] };
}

async function sendTest(c: any, p: any, to: string) {
  const k = await kit(p.id);
  const sample = { ...K.SAMPLE, brand: p.name, brand_handle: handle(p.instagram_handle) || K.SAMPLE.brand_handle, app_link: APP_LINK };
  const m = build(c, p, k, sample, null);
  const r = await resendBatch([{ from: sender(p, k), to: [to], reply_to: k.reply_to || to, subject: "[Test] " + m.subject, html: m.html, text: m.text }], `test-${c.id}-${Date.now()}`);
  if (!r.ok) throw new Oops("The test didn't send: " + r.error);
  await db.from("email_campaigns").update({ test_sent_at: new Date().toISOString() }).eq("id", c.id);
  return { ok: true, to };
}

function checkReady(c: any, k: any) {
  if (!String(c.subject ?? "").trim()) throw new Oops("Add a subject line first.");
  if (!Array.isArray(c.design?.blocks) || !c.design.blocks.length) throw new Oops("The email is empty. Add a block or start from a template.");
  if (!String(k.address ?? "").trim()) throw new Oops("Add your mailing address in Email settings first. US law requires it in every email.");
}
async function sentToday(pid: string) {
  const since = new Date(Date.now() - 86400_000).toISOString();
  const { count } = await db.from("email_campaigns").select("id", { count: "exact", head: true }).eq("program_id", pid).in("status", ["sending", "sent"]).gte("started_at", since);
  return count ?? 0;
}

// Claim the email (only one caller wins), write one row per person, then send in batches of 100.
async function deliver(id: string) {
  const { data: claimed } = await db.from("email_campaigns").update({ status: "sending", started_at: new Date().toISOString(), error: null })
    .eq("id", id).in("status", ["draft", "scheduled"]).select("*").maybeSingle();
  let c = claimed;
  if (!c) { // resume one that stopped part way (function time limit)
    const { data } = await db.from("email_campaigns").select("*").eq("id", id).eq("status", "sending").maybeSingle();
    if (!data) return { ok: false, error: "Already sent or cancelled." };
    c = data;
  }
  const p = await program(c.program_id), k = await kit(p.id);
  if (claimed) {
    const { people, skipped } = await audience(p, c.audience);
    if (people.length > MAX_RECIPIENTS) { await db.from("email_campaigns").update({ status: "failed", error: `Over ${MAX_RECIPIENTS} people. Pick a smaller audience.` }).eq("id", id); return { ok: false }; }
    const rows = [...people.map((x) => ({ campaign_id: id, program_id: p.id, rep_id: x.rep_id, email: x.email, first_name: x.vars.first_name, status: "queued" })),
      ...skipped.filter((s) => okEmail(s.email)).map((s) => ({ campaign_id: id, program_id: p.id, rep_id: s.rep_id, email: s.email, first_name: s.first_name, status: "skipped", reason: s.reason }))];
    for (let i = 0; i < rows.length; i += 500) await db.from("email_sends").upsert(rows.slice(i, i + 500), { onConflict: "campaign_id,email", ignoreDuplicates: true });
    await db.from("email_campaigns").update({ recipients: people.length, skipped: skipped.length,
      snapshot: { from: sender(p, k), reply_to: k.reply_to || null, address: k.address || null, audience: c.audience, no_email: skipped.filter((s) => !okEmail(s.email)).length } }).eq("id", id);
    c.snapshot = { no_email: skipped.filter((s) => !okEmail(s.email)).length };
  }
  // Fresh merge values for everyone still queued.
  const { people } = await audience(p, c.audience);
  const vars = new Map(people.map((x) => [x.email, x.vars]));
  const { data: queued } = await db.from("email_sends").select("id, email, token, rep_id, first_name").eq("campaign_id", id).eq("status", "queued").order("created_at").limit(MAX_RECIPIENTS);
  const from = sender(p, k), owners = k.reply_to ? [] : await ownerEmails(p), reply_to = k.reply_to || owners[0] || "hello@thecollabist.app";
  let sent = 0, failed = 0, lastErr = "";
  for (let i = 0; i < (queued ?? []).length; i += 100) {
    const slice = (queued ?? []).slice(i, i + 100);
    const live = slice.filter((s: any) => vars.has(s.email)), gone = slice.filter((s: any) => !vars.has(s.email));
    if (gone.length) await db.from("email_sends").update({ status: "skipped", reason: "unsubscribed" }).in("id", gone.map((s: any) => s.id)); // left or unsubscribed since
    if (!live.length) continue;
    const items = live.map((s: any) => { const m = build(c, p, k, vars.get(s.email)!, s.token); return { from, to: [s.email], reply_to, subject: m.subject, html: m.html, text: m.text, headers: m.headers }; });
    const r = await resendBatch(items, `camp-${id}-${live[0].id}-${live.length}`);
    const now = new Date().toISOString();
    if (r.ok) { for (let j = 0; j < live.length; j++) await db.from("email_sends").update({ status: "sent", sent_at: now, provider_id: r.ids[j] ?? null }).eq("id", live[j].id); sent += live.length; }
    else { await db.from("email_sends").update({ status: "failed", reason: r.error }).in("id", live.map((s: any) => s.id)); failed += live.length; lastErr = r.error; }
  }
  const { data: tally } = await db.from("email_sends").select("status").eq("campaign_id", id);
  const n = (st: string) => (tally ?? []).filter((t: any) => t.status === st).length;
  const ok = n("sent") > 0 || n("failed") === 0, noEmail = Number(c.snapshot?.no_email ?? 0);
  await db.from("email_campaigns").update({ status: ok ? "sent" : "failed", sent_at: new Date().toISOString(), sent: n("sent"), failed: n("failed"), skipped: n("skipped") + noEmail, error: lastErr || null }).eq("id", id);
  await notifyOwners(p, ok ? `Your email "${String(c.subject).slice(0, 80)}" went to ${n("sent")} ${n("sent") === 1 ? "person" : "people"}.` : `Your email "${String(c.subject).slice(0, 80)}" didn't send: ${lastErr}`);
  return { ok, sent: n("sent"), failed: n("failed"), skipped: n("skipped") + noEmail };
}


// ---------------------------------------------------------------- nudges (invited reps who haven't signed in)
const NUDGE_GAP_DAYS = 3, NUDGE_MAX = 5;
function nudgeDesign(k: any) {
  const n = k.nudge;
  if (n?.design?.blocks?.length) return { subject: n.subject || "", preheader: n.preheader || "", design: n.design };
  const t = K.fromTemplate("nudge", k.style || {});
  return { subject: t.subject, preheader: t.preheader, design: t.design };
}
function inviteVars(i: any, p: any) {
  return { first_name: i.first_name ?? "", last_initial: i.last_initial ?? "", brand: p.name, code: i.discount_code ?? "", link: "", points: "0", tier: tierOf(p, 0), dog_name: "",
    handle: handle(i.handle), brand_handle: handle(p.instagram_handle), app_link: APP_LINK, email: lower(i.email),
    pass_link: `${SITE}/invite.html?t=${i.respond_token}&a=pass`, defer_link: `${SITE}/invite.html?t=${i.respond_token}&a=defer` };
}
const inviteReason = (p: any) => `You're getting this because ${p.name} invited you to its rep team on The Collabist.`;
async function nudge(p: any, ids: string[], userId: string) {
  const k = await kit(p.id); if (!String(k.address ?? "").trim()) throw new Oops("Add your mailing address in Email settings first. US law requires it in every email.");
  const { data: inv } = await db.from("rep_invites").select("*").eq("program_id", p.id).in("id", ids.filter(isUuid).slice(0, 500));
  const { data: un } = await db.from("email_unsubs").select("email").eq("program_id", p.id);
  const gone = new Set((un ?? []).map((u: any) => u.email));
  const d = nudgeDesign(k), from = sender(p, k), owners = k.reply_to ? [] : await ownerEmails(p), reply_to = k.reply_to || owners[0] || "hello@thecollabist.app";
  const skipped: { name: string; why: string }[] = [], go: any[] = [];
  for (const i of inv ?? []) {
    const name = i.first_name || i.email;
    if (i.claimed_at) skipped.push({ name, why: "already joined" });
    else if (i.response === "pass") skipped.push({ name, why: "passed this season" });
    else if (i.response === "defer") skipped.push({ name, why: "asked to wait until next season" });
    else if (!okEmail(i.email)) skipped.push({ name, why: "no email" });
    else if (gone.has(lower(i.email))) skipped.push({ name, why: "unsubscribed" });
    else if ((i.nudge_count ?? 0) >= NUDGE_MAX) skipped.push({ name, why: `already nudged ${NUDGE_MAX} times` });
    else if (i.last_nudged_at && Date.now() - new Date(i.last_nudged_at).getTime() < NUDGE_GAP_DAYS * 86400_000) skipped.push({ name, why: `nudged in the last ${NUDGE_GAP_DAYS} days` });
    else go.push(i);
  }
  let sent = 0; let err = "";
  for (let n = 0; n < go.length; n += 100) {
    const slice = go.slice(n, n + 100);
    const { data: rows } = await db.from("email_sends").insert(slice.map((i) => ({ program_id: p.id, kind: "nudge", invite_id: i.id, email: lower(i.email), first_name: i.first_name, status: "queued" }))).select("id, invite_id, token");
    const tok = new Map((rows ?? []).map((r: any) => [r.invite_id, r]));
    const items = slice.map((i) => { const m = build({ id: "nudge", ...d }, p, k, inviteVars(i, p), tok.get(i.id)?.token ?? null, inviteReason(p)); return { from, to: [lower(i.email)], reply_to, subject: m.subject, html: m.html, text: m.text, headers: m.headers }; });
    const r = await resendBatch(items, `nudge-${p.id}-${(rows ?? [])[0]?.id}`);
    const now = new Date().toISOString();
    if (r.ok) {
      for (let j = 0; j < slice.length; j++) {
        const row = tok.get(slice[j].id);
        if (row) await db.from("email_sends").update({ status: "sent", sent_at: now, provider_id: r.ids[j] ?? null }).eq("id", row.id);
        await db.from("rep_invites").update({ nudge_count: (slice[j].nudge_count ?? 0) + 1, last_nudged_at: now }).eq("id", slice[j].id);
      }
      sent += slice.length;
    } else { err = r.error; await db.from("email_sends").update({ status: "failed", reason: r.error }).in("id", (rows ?? []).map((x: any) => x.id)); }
  }
  if (!sent && err) throw new Oops("The nudge didn't send: " + err);
  return { ok: true, sent, skipped };
}
async function nudgeTest(p: any, to: string) {
  const k = await kit(p.id), d = nudgeDesign(k);
  const v = { ...K.SAMPLE, brand: p.name, brand_handle: handle(p.instagram_handle) || K.SAMPLE.brand_handle, app_link: APP_LINK, email: to, pass_link: `${SITE}/invite.html?t=test&a=pass`, defer_link: `${SITE}/invite.html?t=test&a=defer` };
  const m = build({ id: "nudge", ...d }, p, k, v, null, inviteReason(p));
  const r = await resendBatch([{ from: sender(p, k), to: [to], reply_to: k.reply_to || to, subject: "[Test] " + m.subject, html: m.html, text: m.text }], `nudgetest-${p.id}-${Date.now()}`);
  if (!r.ok) throw new Oops("The test didn't send: " + r.error);
  return { ok: true, to };
}
async function inviteByToken(t: string) {
  if (!isUuid(t)) throw new Oops("This link isn't valid.");
  const { data: i } = await db.from("rep_invites").select("*").eq("respond_token", t).maybeSingle();
  if (!i) throw new Oops("This link isn't valid anymore.");
  return i;
}
// New season started: deferred reps go back to waiting, and the brand is told so it can nudge them.
async function reask() {
  const today = new Date().toISOString().slice(0, 10);
  const { data: def } = await db.from("rep_invites").select("id, program_id, responded_at, reask_season").eq("response", "defer").is("claimed_at", null).limit(2000);
  const byProg = new Map<string, any[]>(); for (const i of def ?? []) byProg.set(i.program_id, [...(byProg.get(i.program_id) ?? []), i]);
  let n = 0;
  for (const [pid, list] of byProg) {
    const { data: s } = await db.from("seasons").select("id, name, starts_on").eq("program_id", pid).lte("starts_on", today).order("starts_on", { ascending: false }).limit(1).maybeSingle();
    if (!s) continue;
    const due = list.filter((i) => i.reask_season !== s.id && String(i.responded_at ?? "").slice(0, 10) < s.starts_on);
    if (!due.length) continue;
    await db.from("rep_invites").update({ response: null, responded_at: null, reask_season: s.id, nudge_count: 0, last_nudged_at: null }).in("id", due.map((i) => i.id));
    n += due.length;
    await notifyOwners(await program(pid), `${s.name ?? "A new season"} started. ${due.length} invited ${due.length === 1 ? "rep" : "reps"} asked to hear from you again now. Nudge them from Reps.`);
  }
  return n;
}

// ---------------------------------------------------------------- unsubscribe
async function byToken(t: string) {
  if (!isUuid(t)) throw new Oops("This link isn't valid.");
  const { data: s } = await db.from("email_sends").select("email, rep_id, program_id").eq("token", t).maybeSingle();
  if (!s) throw new Oops("This link isn't valid anymore.");
  return s;
}
async function unsubscribe(t: string, source: string) {
  const s = await byToken(t);
  await db.from("email_unsubs").upsert({ program_id: s.program_id, email: lower(s.email), rep_id: s.rep_id, source }, { onConflict: "program_id,email", ignoreDuplicates: true });
  // Take them out of the brand's Klaviyo list / Mailchimp tag right away too.
  const { data: ints } = await db.from("email_integrations").select("*").eq("program_id", s.program_id).eq("status", "connected");
  for (const i of ints ?? []) { try { await removeOne(i, lower(s.email)); } catch (e) { console.log("integration unsub", (e as Error).message); } }
  return s;
}
const mask = (e: string) => { const [u, d] = e.split("@"); return (u.length <= 2 ? u[0] + "•" : u.slice(0, 2) + "•".repeat(Math.min(6, u.length - 2))) + "@" + d; };

// ---------------------------------------------------------------- Klaviyo
async function kv(apiKey: string, path: string, init: RequestInit = {}) {
  const r = await fetch("https://a.klaviyo.com/api/" + path, { ...init, headers: { Authorization: `Klaviyo-API-Key ${apiKey}`, revision: KLAVIYO_REV, accept: "application/vnd.api+json", "content-type": "application/vnd.api+json", ...(init.headers ?? {}) } });
  if (r.status === 204) return {};
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Oops("Klaviyo: " + (j?.errors?.[0]?.detail ?? j?.errors?.[0]?.title ?? r.status));
  return j;
}
const klaviyo = {
  async account(k: string) { const j = await kv(k, "accounts/"); return j?.data?.[0]?.attributes?.contact_information?.organization_name ?? "Klaviyo account"; },
  async lists(k: string) {
    const out: any[] = []; let next: string | null = "lists/?fields[list]=name";
    for (let i = 0; next && i < 10; i++) { const j = await kv(k, next); out.push(...(j.data ?? []).map((l: any) => ({ id: l.id, name: l.attributes?.name }))); next = j?.links?.next ? String(j.links.next).replace("https://a.klaviyo.com/api/", "") : null; }
    return out;
  },
  async create(k: string, name: string) { const j = await kv(k, "lists/", { method: "POST", body: JSON.stringify({ data: { type: "list", attributes: { name } } }) }); return { id: j.data.id, name: j.data.attributes.name }; },
  async members(k: string, list: string) {
    const out = new Map<string, string>(); let next: string | null = `lists/${list}/profiles/?fields[profile]=email&page[size]=100`;
    for (let i = 0; next && i < 100; i++) { const j = await kv(k, next); for (const p of j.data ?? []) if (p.attributes?.email) out.set(lower(p.attributes.email), p.id); next = j?.links?.next ? String(j.links.next).replace("https://a.klaviyo.com/api/", "") : null; }
    return out;
  },
  async upsert(k: string, list: string, people: any[]) {
    for (let i = 0; i < people.length; i += 1000) {
      await kv(k, "profile-bulk-import-jobs/", { method: "POST", body: JSON.stringify({ data: { type: "profile-bulk-import-job",
        attributes: { profiles: { data: people.slice(i, i + 1000).map((x) => ({ type: "profile", attributes: { email: x.email, first_name: x.first_name || undefined, last_name: x.last_initial || undefined, properties: x.props } })) } },
        relationships: { lists: { data: [{ type: "list", id: list }] } } } }) });
    }
  },
  async remove(k: string, list: string, ids: string[]) {
    for (let i = 0; i < ids.length; i += 100) await kv(k, `lists/${list}/relationships/profiles/`, { method: "DELETE", body: JSON.stringify({ data: ids.slice(i, i + 100).map((id) => ({ type: "profile", id })) }) });
  },
};

// ---------------------------------------------------------------- Mailchimp
const TAG = "Collabist rep";
async function mc(apiKey: string, path: string, init: RequestInit = {}) {
  const dc = apiKey.split("-")[1];
  if (!dc || !/^[a-z]+\d+$/.test(dc)) throw new Oops("That doesn't look like a Mailchimp API key. It ends in something like -us21.");
  const r = await fetch(`https://${dc}.api.mailchimp.com/3.0/${path}`, { ...init, headers: { Authorization: "Basic " + btoa("collabist:" + apiKey), "Content-Type": "application/json", ...(init.headers ?? {}) } });
  if (r.status === 204) return {};
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Oops("Mailchimp: " + (j?.detail ?? j?.title ?? r.status));
  return j;
}
async function md5(s: string) { const { createHash } = await import("node:crypto"); return createHash("md5").update(s).digest("hex"); }
const MC_FIELDS: [string, string, string][] = [["IGHANDLE", "Instagram", "text"], ["RCODE", "Rep code", "text"], ["RTIER", "Rep tier", "text"], ["RPOINTS", "Rep points", "number"], ["DOGNAME", "Dog name", "text"]];
const mailchimp = {
  async account(k: string) { const j = await mc(k, "?fields=account_name"); return j.account_name ?? "Mailchimp account"; },
  async lists(k: string) { const j = await mc(k, "lists?count=100&fields=lists.id,lists.name,lists.stats.member_count"); return (j.lists ?? []).map((l: any) => ({ id: l.id, name: l.name, count: l.stats?.member_count })); },
  async fields(k: string, list: string) {
    const j = await mc(k, `lists/${list}/merge-fields?count=100&fields=merge_fields.tag`);
    const have = new Set((j.merge_fields ?? []).map((f: any) => f.tag));
    for (const [tag, name, type] of MC_FIELDS) if (!have.has(tag)) { try { await mc(k, `lists/${list}/merge-fields`, { method: "POST", body: JSON.stringify({ tag, name, type, public: false }) }); } catch (e) { console.log("mc field", tag, (e as Error).message); } }
  },
  async upsert(k: string, list: string, x: any) {
    const h = await md5(x.email);
    await mc(k, `lists/${list}/members/${h}`, { method: "PUT", body: JSON.stringify({ email_address: x.email, status_if_new: "subscribed",
      merge_fields: { FNAME: x.first_name || "", LNAME: x.last_initial || "", IGHANDLE: x.props.instagram || "", RCODE: x.props.collabist_code || "", RTIER: x.props.collabist_tier || "", RPOINTS: Number(x.props.collabist_points || 0), DOGNAME: x.props.dog_name || "" } }) });
    await mc(k, `lists/${list}/members/${h}/tags`, { method: "POST", body: JSON.stringify({ tags: [{ name: TAG, status: "active" }, { name: `${TAG}: ${x.props.collabist_brand}`, status: "active" }] }) });
  },
  async untag(k: string, list: string, email: string, brand: string) {
    const h = await md5(email);
    try { await mc(k, `lists/${list}/members/${h}/tags`, { method: "POST", body: JSON.stringify({ tags: [{ name: TAG, status: "inactive" }, { name: `${TAG}: ${brand}`, status: "inactive" }] }) }); }
    catch (e) { if (!/not found|404/i.test((e as Error).message)) throw e; }
  },
  async tagged(k: string, list: string) {
    const t = await mc(k, `lists/${list}/segments?type=static&count=1000&fields=segments.id,segments.name`);
    const seg = (t.segments ?? []).find((s: any) => s.name === TAG); if (!seg) return [] as string[];
    const out: string[] = [];
    for (let off = 0; off < 20000; off += 1000) { const j = await mc(k, `lists/${list}/segments/${seg.id}/members?count=1000&offset=${off}&fields=members.email_address`); const m = (j.members ?? []).map((x: any) => lower(x.email_address)); out.push(...m); if (m.length < 1000) break; }
    return out;
  },
};

// ---------------------------------------------------------------- sync
async function secret(i: any) { const { data, error } = await db.rpc("email_integration_key", { p_id: i.id }); if (error || !data) throw new Oops("Reconnect: the saved key is missing."); return String(data); }
function contact(x: Person, p: any) {
  return { email: x.email, first_name: x.vars.first_name, last_initial: x.vars.last_initial,
    props: { collabist_brand: p.name, collabist_tier: x.vars.tier, collabist_points: Number(x.vars.points || 0), collabist_code: x.vars.code, collabist_referral_link: x.vars.link, instagram: x.vars.handle, dog_name: x.vars.dog_name, collabist_rep: true } };
}
async function sync(i: any) {
  if (!i.list_id) throw new Oops("Pick where reps should go first.");
  const p = await program(i.program_id), k = await secret(i);
  const { people } = await audience(p, { kind: "team" }); // active reps with an email who haven't unsubscribed
  const want = new Set(people.map((x) => x.email));
  const res = { added: 0, updated: 0, removed: 0, total: people.length };
  try {
    if (i.provider === "klaviyo") {
      const have = await klaviyo.members(k, i.list_id);
      res.added = people.filter((x) => !have.has(x.email)).length; res.updated = people.length - res.added;
      await klaviyo.upsert(k, i.list_id, people.map((x) => contact(x, p)));
      if ((i.settings?.left ?? "remove") === "remove") { const drop = [...have].filter(([e]) => !want.has(e)).map(([, id]) => id); await klaviyo.remove(k, i.list_id, drop); res.removed = drop.length; }
    } else {
      await mailchimp.fields(k, i.list_id);
      const had = new Set(await mailchimp.tagged(k, i.list_id).catch(() => [] as string[]));
      for (const x of people) { await mailchimp.upsert(k, i.list_id, contact(x, p)); if (had.has(x.email)) res.updated++; else res.added++; }
      if ((i.settings?.left ?? "remove") === "remove") for (const e of had) if (!want.has(e)) { await mailchimp.untag(k, i.list_id, e, p.name); res.removed++; }
    }
    await db.from("email_integrations").update({ status: "connected", last_synced_at: new Date().toISOString(), last_result: res, last_error: null }).eq("id", i.id);
    return res;
  } catch (e) {
    await db.from("email_integrations").update({ status: "error", last_error: (e as Error).message.slice(0, 300) }).eq("id", i.id);
    throw e;
  }
}
async function removeOne(i: any, email: string) {
  if (!i.list_id) return;
  const k = await secret(i);
  if (i.provider === "klaviyo") { const have = await klaviyo.members(k, i.list_id); const id = have.get(email); if (id) await klaviyo.remove(k, i.list_id, [id]); }
  else { const p = await program(i.program_id); await mailchimp.untag(k, i.list_id, email, p.name); }
}

// ---------------------------------------------------------------- handler
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);
  // One-click unsubscribe from the mail app (RFC 8058): POST with List-Unsubscribe=One-Click.
  const u = url.searchParams.get("u");
  if (u) {
    try { await unsubscribe(u, "one_click"); } catch (e) { console.log("one-click", (e as Error).message); }
    return req.method === "POST" ? new Response("ok", { headers: cors }) : Response.redirect(`${SITE}/unsubscribe.html?t=${encodeURIComponent(u)}&done=1`, 302);
  }
  try {
    const b = await req.json().catch(() => ({}));
    const a = String(b.action ?? "");

    // ---- reps (token in the email)
    if (a === "unsub_info") {
      const s = await byToken(String(b.t ?? "")); const p = await program(s.program_id);
      const { data: un } = await db.from("email_unsubs").select("created_at").eq("program_id", s.program_id).eq("email", lower(s.email)).maybeSingle();
      return json({ brand: p.name, email: mask(lower(s.email)), unsubscribed: !!un });
    }
    if (a === "unsubscribe") { const s = await unsubscribe(String(b.t ?? ""), "link"); return json({ ok: true, brand: (await program(s.program_id)).name }); }
    if (a === "resubscribe") {
      const s = await byToken(String(b.t ?? ""));
      await db.from("email_unsubs").delete().eq("program_id", s.program_id).eq("email", lower(s.email)).in("source", ["link", "one_click"]);
      return json({ ok: true, brand: (await program(s.program_id)).name });
    }

    if (a === "invite_info") {
      const i = await inviteByToken(String(b.t ?? "")); const p = await program(i.program_id);
      return json({ brand: p.name, first_name: i.first_name ?? "", response: i.response ?? null, joined: !!i.claimed_at, app_link: APP_LINK, email: mask(lower(i.email)) });
    }
    if (a === "respond") {
      const i = await inviteByToken(String(b.t ?? "")); const p = await program(i.program_id);
      const r = String(b.answer ?? "");
      if (i.claimed_at) return json({ ok: true, joined: true, brand: p.name });
      if (r === "undo") { await db.from("rep_invites").update({ response: null, responded_at: null, response_note: null }).eq("id", i.id); return json({ ok: true, brand: p.name, response: null }); }
      if (!["pass", "defer"].includes(r)) throw new Oops("Pick an answer.");
      const note = str(b.note, 500) || null;
      await db.from("rep_invites").update({ response: r, responded_at: new Date().toISOString(), response_note: note }).eq("id", i.id);
      if (i.response !== r) await notifyOwners(p, `${i.first_name || "An invited rep"} ${r === "pass" ? "is passing this season" : "asked you to check back next season"}.${note ? ` They said: "${note.slice(0, 160)}"` : ""}`);
      return json({ ok: true, brand: p.name, response: r });
    }
    // ---- cron
    if (a === "tick") {
      const { data: due } = await db.from("email_campaigns").select("id").eq("status", "scheduled").lte("send_at", new Date().toISOString()).limit(10);
      const stuck = await db.from("email_campaigns").select("id").eq("status", "sending").lt("started_at", new Date(Date.now() - 4 * 60_000).toISOString()).limit(5);
      const out: any[] = [];
      for (const c of [...(due ?? []), ...(stuck.data ?? [])]) {
        const { data: full } = await db.from("email_campaigns").select("program_id").eq("id", c.id).single();
        const p = await program(full!.program_id);
        if (!(await planOk(p))) { await db.from("email_campaigns").update({ status: "failed", error: "Your plan is paused. Renew to send." }).eq("id", c.id).eq("status", "scheduled"); continue; }
        try { out.push(await deliver(c.id)); } catch (e) { out.push({ id: c.id, error: (e as Error).message }); }
      }
      const reasked = await reask().catch((e) => { console.log("reask", e); return 0; });
      return json({ ok: true, sent: out, reasked });
    }
    if (a === "sync_all") {
      const { data: ints } = await db.from("email_integrations").select("*").in("status", ["connected", "error"]).not("list_id", "is", null);
      const out: any[] = [];
      for (const i of ints ?? []) {
        if (i.settings?.auto === false) continue;
        if (!(await planOk(await program(i.program_id)))) continue;
        try { out.push({ id: i.id, ...(await sync(i)) }); } catch (e) { out.push({ id: i.id, error: (e as Error).message }); }
      }
      return json({ ok: true, out });
    }

    // ---- brand owners
    const auth = req.headers.get("Authorization") ?? "";
    const asUser = createClient(URL_, key("PUBLISHABLE"), { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await asUser.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
    if (!user) return json({ error: "Please sign in again." }, 401);
    let c: any = null, i: any = null, p: any;
    if (b.id && ["sync", "lists", "pick_list", "settings", "disconnect"].includes(a)) {
      const { data } = await db.from("email_integrations").select("*").eq("id", b.id).maybeSingle(); if (!data) throw new Oops("Not found.");
      i = data; p = await program(i.program_id);
    } else if (b.id) {
      const { data } = await db.from("email_campaigns").select("*").eq("id", b.id).maybeSingle(); if (!data) throw new Oops("Not found.");
      c = data; p = await program(c.program_id);
    } else p = await program(String(b.program_id ?? ""));
    if (!(await isAdmin(user.id, p))) throw new Oops("Only the brand's owners can do that.");

    if (a === "count") {
      const { people, skipped } = await audience(p, b.audience);
      return json({ count: people.length, unsubscribed: skipped.filter((s) => s.reason === "unsubscribed").length, no_email: skipped.filter((s) => s.reason === "no_email").length,
        names: people.slice(0, 6).map((x) => [x.vars.first_name, x.vars.last_initial ? x.vars.last_initial + "." : ""].filter(Boolean).join(" ")) });
    }
    if (a === "nudge") {
      if (!(await planOk(p))) throw new Oops("Nudges need an active plan.");
      return json(await nudge(p, Array.isArray(b.invite_ids) ? b.invite_ids : [], user.id));
    }
    if (a === "nudge_test") { if (!user.email) throw new Oops("Your sign-in has no email to send a test to."); return json(await nudgeTest(p, user.email)); }
    if (a === "unsub") {
      const e = lower(b.email); if (!okEmail(e)) throw new Oops("That email doesn't look right.");
      await db.from("email_unsubs").upsert({ program_id: p.id, email: e, source: "brand" }, { onConflict: "program_id,email", ignoreDuplicates: true });
      return json({ ok: true });
    }
    if (a === "connect") {
      const provider = String(b.provider ?? ""), apiKey = str(b.key, 200);
      if (!["klaviyo", "mailchimp"].includes(provider)) throw new Oops("Pick Klaviyo or Mailchimp.");
      if (!(await planOk(p))) throw new Oops("Connecting an email tool needs an active plan.");
      if (provider === "klaviyo" && !/^pk_[A-Za-z0-9]{20,}$/.test(apiKey)) throw new Oops("Use a Klaviyo private API key. It starts with pk_.");
      const api = provider === "klaviyo" ? klaviyo : mailchimp;
      const account_name = await api.account(apiKey), lists = await api.lists(apiKey);
      const { data: row, error } = await db.from("email_integrations").upsert({ program_id: p.id, provider, key_hint: apiKey.slice(-4), account_name, status: "connected", last_error: null, created_by: user.id },
        { onConflict: "program_id,provider" }).select("*").single();
      if (error) throw new Oops(error.message);
      const { error: ke } = await db.rpc("email_integration_set_key", { p_id: row.id, p_key: apiKey });
      if (ke) throw new Oops("Couldn't save the key safely. Try again.");
      return json({ ok: true, id: row.id, account_name, lists });
    }
    if (a === "lists") { const k = await secret(i); return json({ lists: await (i.provider === "klaviyo" ? klaviyo : mailchimp).lists(k) }); }
    if (a === "pick_list") {
      const k = await secret(i); let list: { id: string; name: string } | undefined;
      if (b.create_name && i.provider === "klaviyo") list = await klaviyo.create(k, str(b.create_name, 80));
      else { const all = await (i.provider === "klaviyo" ? klaviyo : mailchimp).lists(k); list = all.find((l: any) => l.id === b.list_id); }
      if (!list) throw new Oops("Pick a list from the account.");
      await db.from("email_integrations").update({ list_id: list.id, list_name: list.name }).eq("id", i.id);
      return json({ ok: true, list });
    }
    if (a === "sync") { if (!(await planOk(p))) throw new Oops("Syncing needs an active plan."); return json({ ok: true, ...(await sync({ ...i })) }); }
    if (a === "settings") {
      const s = { auto: b.settings?.auto !== false, left: b.settings?.left === "keep" ? "keep" : "remove" };
      await db.from("email_integrations").update({ settings: s, status: i.status === "paused" ? "connected" : i.status }).eq("id", i.id); return json({ ok: true, settings: s });
    }
    if (a === "disconnect") { await db.rpc("email_integration_drop", { p_id: i.id }); return json({ ok: true }); }

    if (!c) throw new Oops("Pick an email.");
    if (a === "test") {
      if (!user.email) throw new Oops("Your sign-in has no email to send a test to.");
      return json(await sendTest(c, p, user.email));
    }
    if (a === "send" || a === "schedule") {
      if (c.status !== "draft") throw new Oops("Only drafts can be sent. Duplicate it to send again.");
      if (!(await planOk(p))) throw new Oops("Sending needs an active plan. Your drafts are saved.");
      const k = await kit(p.id); checkReady(c, k);
      if ((await sentToday(p.id)) >= MAX_PER_DAY) throw new Oops(`You've sent ${MAX_PER_DAY} emails in the last day. Schedule this one for tomorrow.`);
      const { people } = await audience(p, c.audience);
      if (!people.length) throw new Oops("Nobody in this audience can get email yet.");
      if (a === "schedule") {
        const at = new Date(String(b.send_at ?? "")); if (isNaN(at.getTime()) || at.getTime() < Date.now() + 60_000) throw new Oops("Pick a time at least a few minutes from now.");
        if (at.getTime() > Date.now() + 60 * 86400_000) throw new Oops("Schedule up to 60 days ahead.");
        await db.from("email_campaigns").update({ status: "scheduled", send_at: at.toISOString(), recipients: people.length }).eq("id", c.id).eq("status", "draft");
        return json({ ok: true, scheduled: at.toISOString(), count: people.length });
      }
      return json(await deliver(c.id));
    }
    if (a === "unschedule") { await db.from("email_campaigns").update({ status: "draft", send_at: null }).eq("id", c.id).eq("status", "scheduled"); return json({ ok: true }); }
    if (a === "cancel") { await db.from("email_campaigns").update({ status: "cancelled" }).eq("id", c.id).in("status", ["draft", "scheduled"]); return json({ ok: true }); }
    throw new Oops("unknown action");
  } catch (e) {
    if (e instanceof Oops) return json({ error: e.message }, 400);
    console.log("collabist-email", (e as Error).stack ?? e);
    return json({ error: "Something went wrong. Try again in a minute." }, 500);
  }
});
