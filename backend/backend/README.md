# Job Portal – Backend API

Node.js + Express + MySQL 8. The database already enforces the business rules (triggers and
stored procedures), so this API is thin: it authenticates, authorises, runs plain SQL (including
operational and gold analytics views) and calls `sp_submit_application` / `sp_change_application_status`.
Database errors raised by those rules (`SIGNAL SQLSTATE '45000'`) are returned to the client as 4xx JSON errors.

## Setup

1. Load `database/job_portal_Final.sql` into MySQL (it drops and recreates the `job_portal` database, including all 4 operational views and 6 gold analytics views). If you already imported an earlier SQL file, run only `database/gold_views.sql` to add the gold views without wiping data.
2. `cd backend/backend && npm install`
3. `cp .env.example .env` and set `DB_USER`, `DB_PASSWORD`, and (optionally) `GROQ_API_KEY`.
4. `npm run reset-passwords` (dev only) – gives every seeded account the password `Password123!`.
5. `npm run dev` → http://localhost:3000/api/health
6. Run tests against the live database:
   - `npm test` (58 core + Gold Views analytics checks)
   - `npm run test:profile` (seeker profile, resumes, certifications, languages, preferences)
   - `npm run test:hiring` (interviews, panelist feedback, offers)
   - `npm run test:startup` (session revocation on startup)
   - `npm run test:support` (support tickets, agent queue, internal notes, status lifecycle)
   - `npm run test:billing` (plans, subscribe/change/renew/cancel, failed payments, refunds, job quota)
   - `npm run test:admin`, `npm run test:company`, `npm run test:extras` (admin console, company management, matching/recruiter/documents)

The full endpoint list is generated from the code: run `npm run docs` and read `docs/04_API_REFERENCE.md`.

Sample logins (password `Password123!` after step 4):

| Role | E-mail |
|---|---|
| Job seeker | youssef.ibrahim@mail.example.com |
| Employer (NileStack) | dina.mansour@nilestack.example.com |
| Recruiter (NileStack) | bassem.lotfy@nilestack.example.com |
| Admin | karim.elsayed@jobportal.example.com |

Troubleshooting: if MySQL 8 reports `caching_sha2_password` / public key errors on a non-local host,
set `DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true` in `.env` (localhost is allowed automatically).

## Authentication

`POST /api/auth/login` returns a random opaque token. Only its SHA-256 hash is stored in
`User_Sessions`, so logout really invalidates it. Send it as `Authorization: Bearer <token>`.
Sessions last `SESSION_DAYS` (default 7). When `REVOKE_SESSIONS_ON_START=true`, active sessions are ended on server startup.

## Endpoints

| Method & path | Who | What |
|---|---|---|
| POST `/api/auth/register` | public | `role: "seeker"` or `"employer"` (+ `company`) |
| POST `/api/auth/login`, `/logout` · GET `/api/auth/me` | | session handling |
| GET `/api/lookups` | public | categories, job types, skills, cities, … for forms/filters |
| GET `/api/jobs` | public | search: `q, category_id, job_type_id, experience_level_id, work_mode, city_id, skill_id, min_salary, page, limit` |
| GET `/api/jobs/:id` | public | full detail (+ `myApplication`, `saved` when signed in as seeker) |
| POST `/api/jobs` | employer/recruiter | create draft or published job with skills, locations, benefits, questions (+ `internship` / `volunteer` details) |
| PATCH `/api/jobs/:id/status` | employer/recruiter | publish / close / archive |
| POST `/api/applications` | seeker | apply (answers screening questions) |
| GET `/api/applications/mine` | seeker | my applications (includes `pending_offers` & `upcoming_interviews`) |
| GET `/api/applications/:id` | applicant or employer | details, history, answers, interviews (with panel/feedback for employers), offers |
| PATCH `/api/applications/:id/status` | employer (or applicant: Withdrawn) | move through the pipeline |
| POST `/api/applications/:id/withdraw` | seeker | withdraw |
| GET `/api/applications/:id/colleagues` · POST `/api/applications/:id/interviews` | employer/recruiter | schedule interviews & assign panelists |
| GET `/api/interviews` · PATCH `/api/interviews/:id/status`, `/response` · POST `/api/interviews/:id/feedback` | seeker / employer | view schedule, respond, update status, submit panelist feedback |
| POST `/api/applications/:id/offers` · PATCH `/api/offers/:id` | employer / seeker | issue, withdraw, accept, or decline offers |
| GET `/api/employer/companies`, `/jobs`, `/jobs/:id/applications` | employer/recruiter | dashboard + pipeline (`v_job_conversion` & `v_application_pipeline`) |
| GET `/api/analytics/overview`, `/categories`, `/skills` | public | platform KPIs, category demand & skill demand (`v_gold_*`) |
| GET `/api/analytics/employer`, `/employer/jobs/:id` | employer/recruiter | company hiring summary & per-job funnel (`v_gold_*`) |
| GET `/api/analytics/seeker` | seeker | personal application funnel & match stats (`v_gold_seeker_activity`) |
| GET `/api/ai/status` · POST `/api/ai/chat` | guest / seeker / employer | role-aware Groq AI recruitment assistant (read-only DB views) |
| GET/PUT `/api/profile` · skills · educations · experiences · certifications · languages · resumes (`POST`, `PATCH /:id/default`, `DELETE`) · preferences | seeker | full profile management |
| GET/POST `/api/support/tickets` · GET `/tickets/:id` · POST `/tickets/:id/messages` · PATCH `/tickets/:id` · GET `/my-payments` (under `/api/support`) | signed in; Support Agents also get `?scope=queue` and internal notes | support tickets: customer conversation, agent queue, status/priority/assignment |
| GET `/api/billing/plans` (public) · GET `/api/billing/me` · POST `/api/billing/subscribe` · POST `/api/billing/subscriptions/:id/renew` · `/cancel` · PATCH `/subscriptions/:id` · POST `/api/billing/payments/:id/refund` | signed in; refunds: Support Agent / Admin | plans, subscribe or change plan, renew, cancel, auto-renew, payment history, refunds (simulated DemoPay gateway, no card data) |
| GET/POST/DELETE `/api/saved` | seeker | bookmarks |
| GET `/api/notifications` · PATCH `/:id/read` · POST `/read-all` | signed in | notifications |
