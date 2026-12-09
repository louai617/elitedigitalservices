# EMS Team — staff workspace

Private app for Elite Media Solutions staff at **team.elitemedia.qa**.
Next.js 16 + Prisma + PostgreSQL, served behind the VPS's nginx.

## Roles

| Role | Access |
|---|---|
| CEO, Project Manager | Everything |
| Admin | Team accounts (not CEO/PM), clients, equipment, leave approvals, time reports, all projects |
| Creative Director | Creates/edits projects, any task, approves files, all projects, time reports |
| Staff | Projects they're on, their own tasks, uploads, time, leave requests, equipment bookings |
| Client | The client portal only (`/portal`): their company's projects — progress, milestones, upcoming shoots, files shared with them (approve / request changes), and messages with the team |

Rules live in `lib/permissions.js`.

## Features

Dashboard · projects & clients · Kanban tasks with comments · shared calendar
(meetings, shoots, leave, deadlines) · equipment with clash-free booking ·
files with review/approval and comments · time tracking with CSV export ·
leave requests and approvals · team management · client portal.

## Portfolio

**Portfolio** (CEO, Project Manager, Creative Director) manages the projects
shown on elitemedia.qa: publish/hide, order, text, cover, gallery and video
groups, optionally linked to a CRM project (“+ Add to portfolio” on a project).
The website reads `/api/portfolio` and refreshes the moment you save.
Uploads go to `/var/www/ems-media/portfolio` (served by nginx); videos get
their index moved to the front for instant playback, plus a poster frame.

## SEO & Insights engine

**SEO & Insights** (CEO, PM, Admin, Creative Director; settings: CEO & PM) runs
the website's Insights section:

- **Discovery** (daily): Google Trends and Google News RSS, publication feeds,
  Reddit (official API, once an app is added) → Gemini groups items into topics,
  each tied to the source items behind it → duplicates removed → scored 0–100
  (configurable weights; factors without real data are marked unavailable,
  never guessed). Keyword Planner volumes and Search Console data are used
  when connected.
- **Writing**: research package (sources + Google Search grounding notes with
  their pages) → Gemini writes Markdown → links not in the research or on the
  site are removed → SEO + quality checks (explainable) → one revision pass
  if below the bar → cover image → publish / approval queue / manual.
- **Search Console** (OAuth, read-only): daily sync; analytics, opportunities
  (low CTR, near page one, declining pages, content gaps).
- **Refresh**: weekly scan of published articles (outdated, broken links,
  falling traffic, low CTR, new search questions) → AI update → applied only
  when approved; URL kept, dateModified moves only on meaningful change.
- **Arabic**: localised editions linked by hreflang; published automatically
  only in automatic mode and only above the quality bars.

Scheduler: `/usr/local/bin/ems-seo-tick` every 10 minutes (cron) →
`POST /api/seo/tick`. Jobs are resumable, locked, retried with backoff, and
wait for the Gemini quota to reset instead of failing.

The website reads published articles from `/api/insights` and is refreshed
via `/api/revalidate-insights` on every change; it falls back to
`content/posts` if the CRM can't be reached.

## Client portal

Create logins on **Clients → Client portal access**. On a project, tick
“Show to the client as a milestone” on tasks, use **Share with client** on
files, and talk to the client in the **Client** tab. Everything else stays
internal.

## Server

- Install / repair: `bash /var/www/ems/scripts/team-setup.sh` (as root)
- Updates: `bash /var/www/ems/scripts/vps-deploy.sh` (also updates the website)
- New account or forgotten password: `cd /var/www/ems/team && sudo -u ems node scripts/create-user.mjs`
- Logs: `journalctl -u ems-team -f`
- Uploads: `/var/www/ems-team-files` · DB backups: `/var/backups/ems-team` (nightly, 14 days)

## Local development

```
cp .env.example .env    # point DATABASE_URL at a local Postgres
npm install
npx prisma migrate dev
node scripts/create-user.mjs
npm run dev             # http://localhost:3010
```
