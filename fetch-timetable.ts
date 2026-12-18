// @ts-nocheck
// Supabase Edge Function "fetch-timetable".
// Settings: turn OFF "Verify JWT" for this function. Add secret CRON_SECRET (only needed for the daily schedule).
// Two ways to call it: (1) the app's "Update from link" button (uses your login), (2) the daily cron job (x-cron header).
import { createClient } from "npm:@supabase/supabase-js@2";
import * as XLSX from "npm:xlsx@0.18.5";
const CORS = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type, x-cron","Access-Control-Allow-Methods":"POST, OPTIONS"};
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const MN = {January:1,February:2,March:3,April:4,May:5,June:6,July:7,August:8,September:9,October:10,November:11,December:12};
const SL = ["11:20-12:20","13:00-14:00","14:10-15:10","15:20-16:20","16:30-17:30"], CO = [3,5,7,9,11];
function parse(buf, div) {
  const wb = XLSX.read(new Uint8Array(buf), { type: "array" });
  const ws = wb.Sheets["FY BBA Schedule"] || wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
  const out = {}; let cur = null;
  for (const r of rows) {
    const m = typeof r[1] === "string" && /(\w+) (\d+), (\d{4})/.exec(r[1]);
    if (m && MN[m[1]]) cur = `${m[3]}-${String(MN[m[1]]).padStart(2,"0")}-${m[2].padStart(2,"0")}`;
    const c = r[2];
    if (!cur || typeof c !== "string" || c.split("\n")[0].trim() !== div) continue;
    const room = c.split("\n")[1] || "", it = [];
    SL.forEach((time, k) => {
      const v = r[CO[k]]; if (!v || ["—","-"].includes(String(v).trim())) return;
      const V = String(v), L = V.split("\n");
      const s = V.includes("CANCELLED") ? "CANCELLED" : V.includes("RESCHEDULE") ? "RESCHEDULED" : "ok";
      let sj, fc;
      if (s !== "ok") { sj = L[0]; fc = L.length > 2 ? L[L.length-2] : ""; }
      else { const i = L[0].indexOf(" / "); sj = i < 0 ? L[0] : L[0].slice(0,i); fc = i < 0 ? "" : L[0].slice(i+3); }
      it.push({ time, subject: sj.trim(), faculty: fc.trim(), room: L.slice(1).find(l => l.startsWith("Rm")) || room, status: s });
    });
    out[cur] = it;
  }
  return out;
}
async function refresh(sb, userId, sp, div) {
  if (!sp) return { ok: false, msg: "No timetable link saved yet." };
  let res;
  try { res = await fetch(sp + (sp.includes("?") ? "&" : "?") + "download=1", { redirect: "follow" }); }
  catch (e) { return { ok: false, msg: "The server couldn’t reach that link: " + e.message }; }
  if (!res.ok) return { ok: false, msg: `SharePoint answered ${res.status}. Check the link is shared as “Anyone with the link can view” and hasn’t expired.` };
  const buf = await res.arrayBuffer(), b = new Uint8Array(buf);
  if (!(b[0] === 0x50 && b[1] === 0x4B)) return { ok: false, msg: "The link returned a web page, not an Excel file. Open it in a private window: if it asks you to sign in, change sharing to “Anyone with the link”." };
  let days;
  try { days = parse(buf, div); } catch (e) { return { ok: false, msg: "Downloaded the file but couldn’t read it: " + e.message }; }
  const n = Object.keys(days).length;
  if (!n) return { ok: false, msg: `Downloaded the file but found no classes for division ${div}. Check the division letter in Settings.` };
  const { error } = await sb.from("tt_cache").upsert({ user_id: userId, days, updated_at: new Date().toISOString() });
  if (error) return { ok: false, msg: "Couldn’t save the timetable (is tt_cache created? " + error.message + ")" };
  return { ok: true, msg: `Updated: ${n} days for division ${div}.` };
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const sb = createClient(Deno.env.get("SUPABASE_URL"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"));
  if (req.headers.get("x-cron") && req.headers.get("x-cron") === Deno.env.get("CRON_SECRET")) {
    const { data } = await sb.from("planner").select("user_id,data");
    let ok = 0, fail = 0;
    for (const r of data || []) { const sp = r.data?.set?.sp; if (!sp) continue; const o = await refresh(sb, r.user_id, sp, r.data.set.div || "K"); o.ok ? ok++ : fail++; }
    return J({ ok: true, msg: `updated ${ok}, failed ${fail}` });
  }
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await sb.auth.getUser(token);
  if (!u?.user) return J({ ok: false, msg: "Not signed in." }, 401);
  let body = {}; try { body = await req.json(); } catch (_) {}
  let sp = body.sp, div = body.div;
  if (!sp) { const { data } = await sb.from("planner").select("data").eq("user_id", u.user.id).maybeSingle(); sp = data?.data?.set?.sp; div = div || data?.data?.set?.div; }
  return J(await refresh(sb, u.user.id, sp, div || "K"));
});
