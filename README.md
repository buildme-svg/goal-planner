Goal Planner

A mobile-first web app for tracking goals, sleep, and expenses—synced across laptop and phone via Supabase.

Features
- Cross-Device Sync: Real-time auth and cloud sync across desktop and mobile browsers.
- Sleep Tracker: Auto-calc or decimal logging, 1–5 quality, 7-day avg, trends, streaks, quick-log ("slept 7.5h"), and Undo.
- Expense & Income: Categories, budgets, ₹20k goal, trip savings, net balance, quick-log ("spent 250 lunch"), and Undo.
- Timetable Sync: Automated schedule fetching via fetch-timetable.ts.
- Dark UI: Fast, responsive single-file interface (index.html).

How to Use
1. Open the website on your laptop or phone.
2. Sign in to keep your data synced across devices.

Files
- index.html — Full app (UI, trackers, sync)
- fetch-timetable.ts — Timetable fetcher
- supabase_setup.sql — Database schema
