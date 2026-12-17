-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- 1) Table that holds the auto-downloaded timetable for each user
create table if not exists tt_cache (
  user_id uuid primary key references auth.users on delete cascade,
  days jsonb not null,
  updated_at timestamptz default now()
);
alter table tt_cache enable row level security;
create policy "read own timetable" on tt_cache for select using (auth.uid() = user_id);

-- 2) Daily schedule (07:00 IST = 01:30 UTC). Replace BOTH placeholders first:
--    <CRON_SECRET> = any long random text you also save as the function secret CRON_SECRET
--    <PUBLISHABLE_KEY> = your sb_publishable_... key
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('fetch-timetable', '30 1 * * *', $$
  select net.http_post(
    url := 'https://uyzlrjwdnezontgmkmfs.supabase.co/functions/v1/fetch-timetable',
    headers := '{"Content-Type":"application/json","x-cron":"<CRON_SECRET>","apikey":"<PUBLISHABLE_KEY>"}'::jsonb
  );
$$);
