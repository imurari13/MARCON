# MarcOn

React (Vite) + Express + MongoDB (Mongoose), cookie sessions stored in MongoDB.

## Run
1. `cp backend/.env.example backend/.env` — set `MONGODB_URI` (local `mongodb://127.0.0.1:27017` or Atlas) and a `SESSION_SECRET` of 32+ characters.
2. `npm install` (installs `gsap` too)
3. `npm run admin:create -w backend` — creates the first CEO from the `INITIAL_ADMIN_*` vars. Remove the password var afterwards.
4. `npm run dev` → http://localhost:5173 (API on :4000, health at `/api/health/ready`). Vite proxies `/api` to the backend, so no frontend `.env` is needed in development.

Set `APP_TIMEZONE` (default `Asia/Kolkata`) so attendance days roll over at local midnight, not UTC.

## What works
- Login / logout and server-side sessions
- Overview stats (org-wide for CEO/HR, personal for others)
- Attendance: check in / check out, 31-day history. If you checked in on an earlier day and never checked out, you can't check in again until you have sent a correction request for that day (the Attendance page shows a banner with a one-click "Request correction")
- Corrections: employees request a missing check-in/out (validated against the day, one pending request per day); CEO/HR approve or reject and the employee is notified
- Reports (CEO/HR, `/reports`): month picker, org KPIs, people-per-day column chart, ranking by hours or days, sortable table, and a per-person drill-down with a bar per day. **Export Excel** downloads a workbook with Summary, Daily log and Leave sheets
- Dashboard (CEO/HR): "Out of office today" roster plus who starts leave in the next 7 days
- Leave: request, list own; CEO/HR approve/reject (conditional update, cannot review your own)
- New leave requests are emailed to `hr@marcamor.com` and the assigned manager/reviewers. Configure `SMTP_*` or `RESEND_API_KEY` in `backend/.env` for email delivery.
- People (CEO/HR): list, add, activate/deactivate
- No screenshot/monitoring code.

## Attendance reminders
The API checks every minute (company time zone, skips Sundays, 2nd Saturdays, holidays and approved leave) and sends an **in-app notification and an email** to each person:

| When | Who | Message |
| --- | --- | --- |
| 15 min before shift | not checked in | shift starts soon |
| At shift start | not checked in | check in within the grace period |
| After grace (10 min) | not checked in | you are late (repeat-safe, once per day) |
| 30 min after start | their manager | "X hasn't checked in" |
| At shift end | checked in, not out | don't forget to check out |
| Morning after | unclosed punch | missed check-out, request correction |

Each message is sent once per person per day (unique key in MongoDB), so restarts and multiple servers never double-send. People can switch emails off under Preferences. Configure `SMTP_*` or `RESEND_API_KEY` for email; without either, in-app reminders still work. On hosts that sleep, set `CRON_SECRET` and ping `GET /api/health/tick?secret=…` every 5 minutes. Manual run: `npm run attendance:remind -w backend`.

## Video meetings
`/meetings` lists, schedules and starts video rooms (WebRTC, up to 8 people per room, with chat, reactions, screen share and a speaking glow). Invitations, a reminder 10 minutes before and a "live now" alert go out in-app, by email and by WhatsApp; the dashboard and Announcements page show a live **Happening now** panel. Signalling runs on the API server at `/ws/meetings` using the normal login session. Cameras need HTTPS in production. Add a TURN server (`ICE_SERVERS`) if people on strict networks can't connect.

## Channels
Every notification (reminders, meeting invites, announcements) is delivered in-app, by email (`SMTP_*` or `RESEND_API_KEY`) and by WhatsApp (`WHATSAPP_*`, needs an approved Meta template). People manage their number and channels under Preferences.

## Not yet done
Binary file storage needs production provider configuration. Verify against your own MongoDB before relying on it.

## MarcOn AI

MarcOn AI is a read-only, permission-scoped assistant at `/ai`. It uses only Ollama through the backend; the browser never receives the Ollama URL or sends company context directly to a model.

1. Install and run Ollama on a private host, then pull the configured model (the development default is `llama3.2:3b`).
2. Set `AI_ENABLED=true`, `OLLAMA_BASE_URL`, and model names in `backend/.env`.
3. Restart the backend. `/api/ai/status` reports whether the configured model is reachable.

The first delivery covers personal/team-authorized work items, attendance, leave, private AI conversation history, and approved text knowledge documents. HR and CEO users can add approved text documents from `POST /api/ai/knowledge/upload`; file extraction, project/client/chat/meeting retrieval, vector embeddings, and streaming require their corresponding data and storage modules to be introduced first. AI requests are rate-limited, logged, and fail closed when Ollama is unavailable.

Do not put a public Ollama endpoint behind the frontend or expose it to the internet. Keep it on a private network accessible only to the API service.

## Reports API (CEO/HR)

| Endpoint | Returns |
| --- | --- |
| `GET /api/reports/month?month=YYYY-MM` | totals, per-day head-count, one summary row per active person |
| `GET /api/reports/employee/:id?month=YYYY-MM` | one person's summary and every day of the month |
| `GET /api/reports/export?month=YYYY-MM` | `.xlsx` (Summary, Daily log, Leave); audited as `ATTENDANCE_REPORT_EXPORTED` |

A working day is a weekday that is not a holiday. Days before a person's account was created are not counted against them, and today is never "absent" until the day is over. Hours come from check-in to check-out; a past day with no check-out counts as a missed punch-out with 0 hours until a correction is approved.

## Role and permission matrix

| Area | Employee | Manager | HR | CEO |
| --- | --- | --- | --- | --- |
| Personal attendance, leave, corrections, work items | Own records | Own records | Own records | Own records |
| Team leave and overtime approvals | — | Direct reports only | Organization | Organization |
| People, departments, schedules, shifts | — | View assigned team via approvals | Manage | Manage |
| Leave policy, payroll, audit log, analytics | — | — | Manage/view | Manage/view |
| Announcements and document vault | Read/acknowledge own | Read/acknowledge own | Publish/manage | Publish/manage |
| MFA | Optional | Optional | Required/enrollable | Required/enrollable |
| Organizations | — | — | — | Manage |

## Multi-tenant migration

Before deploying tenant isolation over an existing database, run `npm run tenant:migrate -w backend`. It assigns existing records to the `default` organization and updates user uniqueness indexes to be organization-scoped.
