# JobPortal — Full-Stack Job Portal & Recruitment Platform

A full-stack recruitment and job-search platform built with **MySQL 8.0**, **Node.js (Express 5)**, and **React 19 (Vite 8)**, combining database-enforced business rules, Gold Analytics Views, full interview & offer workflows, seeker profile management, live notifications, a Light/Dark theme toggle, and a role-aware **Groq AI Recruitment Assistant**.

## Key Features

- **Database-First Architecture (`MySQL 8.0`)**: 63-table normalized schema with triggers, stored procedures (`sp_submit_application`, `sp_change_application_status`), 4 operational views, and 6 Gold Analytics views (`v_gold_*`).
- **Job Seeker Workflows**: Browse/filter open jobs, apply with screening questions, save jobs, manage full profile (skills, experiences, educations, certifications, languages, resumes & default resume, job preferences), track application details/offers/interviews, and view personal funnel analytics.
- **Employer & Recruiter Workflows**: Post jobs (full-time, part-time, contract, internship, volunteering), manage pipelines, schedule interviews with panelists, record panelist feedback, issue/withdraw offers, and track company & per-job conversion analytics.
- **Real-Time UX & Security**: Navbar notification bell with unread counts, automatic session expiry handling (`auth-expired`), optional startup session revocation (`REVOKE_SESSIONS_ON_START`), and a persistent top-right Light/Dark mode toggle.
- **Role-Aware AI Assistant (`JobPortal AI`)**: Floating chatbox powered by Groq (`qwen/qwen3.8-27b`) querying live read-only database views for guests, seekers, and employers.

## Project Structure

> **Note:** Both the backend and frontend live in nested folders (`backend/backend` and `frontend/frontend`).

```text
job_portal_platform/
├── database/
│   ├── job_portal_Final.sql      # Full schema, triggers, procedures, seed data & all 10 views
│   └── gold_views.sql            # Standalone Gold Views script (for existing DB upgrades)
├── backend/
│   └── backend/                  # Express 5 API + MySQL2 + Hiring + Analytics + Groq AI + 4 test suites
├── frontend/
│   └── frontend/                 # React 19 + React Router 7 + Vite 8 web app
└── docs/                         # ERD, relational mapping, normalization & DB specification PDFs
```

## Prerequisites

- **MySQL 8.0+** (MySQL Workbench or `mysql` CLI)
- **Node.js 20.19+** and **npm** *(required by Vite 8)*
- **Groq API Key** *(optional — only needed to enable the AI chatbox; free keys at [console.groq.com](https://console.groq.com))*

## Quick Start

1. **Import the database**: Run `database/job_portal_Final.sql` in MySQL Workbench (or `mysql -u root -p < database/job_portal_Final.sql`).
2. **Configure & start the Backend**:
   ```powershell
   cd backend/backend
   npm install
   Copy-Item .env.example .env   # then set DB_PASSWORD (and optional GROQ_API_KEY)
   npm run reset-passwords
   npm run dev
   ```
3. **Start the Frontend** (in a second terminal):
   ```powershell
   cd frontend/frontend
   npm install
   npm run dev
   ```
4. Open **`http://localhost:5173`**.

## Running Backend Tests

With MySQL and the backend configured:
```powershell
cd backend/backend
npm test
npm run test:profile
npm run test:hiring
npm run test:startup
```

## Demo Accounts (Password: `Password123!` after `npm run reset-passwords`)

| Role | Email |
|---|---|
| **Job Seeker** | `youssef.ibrahim@mail.example.com` |
| **Employer (NileStack)** | `dina.mansour@nilestack.example.com` |
| **Recruiter (NileStack)** | `bassem.lotfy@nilestack.example.com` |
| **Admin** | `karim.elsayed@jobportal.example.com` |

## Daily Job-Match Emails (automation)

Every day at 8:00 AM (Cairo time) each active job seeker gets an email with their top job matches.

**Setup**
1. Copy `backend/backend/.env.example` to `.env` and fill in the `SMTP_*` values
   (for Gmail use an App Password, not your normal password).
2. Seed users have fake `@example.com` emails, so set `FALLBACK_RECIPIENT` to your own email to receive test emails.

**Commands** (run from `backend/backend`)
```
npm run daily-emails:dry        # preview only, sends nothing
npm run daily-emails            # send once now
npm run daily-emails:schedule   # keep running and send every day at 8:00
```
On Windows you can also schedule `run-daily-emails.bat` with Task Scheduler.