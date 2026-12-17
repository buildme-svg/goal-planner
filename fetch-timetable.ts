// @ts-nocheck
// Supabase Edge Function "fetch-timetable". Turn OFF "Verify JWT" for this function and set secret CRON_SECRET.
import { createClient } from "npm:@supabase/supabase-js@2";
import * as XLSX from "npm:xlsx@0.18.5";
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
Deno.serve(async (req) => {
  if (req.headers.get("x-cron") !== Deno.env.get("CRON_SECRET")) return new Response("unauthorized", { status: 401 });
  const sb = createClient(Deno.env.get("SUPABASE_URL"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"));
  const { data } = await sb.from("planner").select("user_id,data");
  let ok = 0, fail = 0;
  for (const r of data || []) {
    const sp = r.data?.set?.sp; if (!sp) continue;
    try {
      const res = await fetch(sp + (sp.includes("?") ? "&" : "?") + "download=1", { redirect: "follow" });
      if (!res.ok) { fail++; continue; }
      const days = parse(await res.arrayBuffer(), r.data.set.div || "K");
      if (!Object.keys(days).length) { fail++; continue; }
      await sb.from("tt_cache").upsert({ user_id: r.user_id, days, updated_at: new Date().toISOString() });
      ok++;
    } catch (_) { fail++; }
  }
  return new Response(`updated ${ok}, failed ${fail}`);
});
