# Job Portal & Recruitment System: project documentation

A full-stack recruitment platform (MySQL 8, Node.js/Express 5, React 19) built on a 63-table database design.
This folder is the documentation set. Start here.

| File | What it is for |
|---|---|
| [01_SETUP.md](01_SETUP.md) | Install and run the project on Windows, the `.env` settings, and fixes for the problems people actually hit |
| [02_ARCHITECTURE.md](02_ARCHITECTURE.md) | How the system is built: layers, request flow, sessions, business rules, the AI assistant |
| [03_USER_GUIDE.md](03_USER_GUIDE.md) | What every user role can do, screen by screen, with the demo accounts |
| [04_API_REFERENCE.md](04_API_REFERENCE.md) | All 105 endpoints (generated from the code) |
| [05_DATABASE_COVERAGE.md](05_DATABASE_COVERAGE.md) | Which routes and screens use each of the 63 tables (generated) |
| [06_TESTING.md](06_TESTING.md) | The 9 automated test suites (289 checks) and what each one proves |
| [07_SECURITY.md](07_SECURITY.md) | The security measures in place, and the known gaps |
| [08_REPORT_OUTLINE.md](08_REPORT_OUTLINE.md) | A chapter plan for the written report, with the screenshots to take |
| [09_DEMO_SCRIPT.md](09_DEMO_SCRIPT.md) | A 12-minute live demonstration script |
| [10_DESIGN_DECISIONS.md](10_DESIGN_DECISIONS.md) | Assumptions, simplifications, limitations and future work |
| `*.pdf` | The design documents: database specification, ERD, relational mapping, normalization |

## The project in numbers

| | |
|---|---|
| Database | 63 tables in 14 modules, 50 triggers, 27 procedures/functions, 10 views (4 operational, 6 gold analytics) |
| Backend | 18 route files, 105 endpoints, about 2,800 lines |
| Frontend | 21 pages, 15 components, about 4,300 lines (React, plain CSS, light and dark theme) |
| Tests | 9 suites, 289 automated checks, all passing on a freshly loaded database |
| Roles | Visitor, job seeker, employer, recruiter, support agent, admin |

## What the system does

| Module | Features |
|---|---|
| 1 Users and access | Register, login, sessions, roles and permissions, account suspension |
| 2 Seeker profiles | Skills, experience, education, certifications, languages, resumes, job preferences |
| 3 Companies and recruiters | Company profile, offices, departments, team; recruiters with client companies and agencies |
| 4 Job postings | Search and filters, posting with skills, requirements, benefits, locations, screening questions; internships and volunteering |
| 5 Applications | Apply with answers, status pipeline with history, shortlisting, supporting documents, withdraw |
| 6 Interviews and hiring | Schedule with panelists, accept or decline, feedback scores, offers (issue, accept, decline, withdraw, expire) |
| 7 Matching | Rule-based match scores (skills, experience, work mode), saved jobs |
| 8 Notifications | Live bell with unread count for applications, interviews, offers, support, billing |
| 9 Analytics | Employer and seeker dashboards on gold views, job view tracking |
| 10 to 12 Reference data | Countries, cities, languages, currencies, internship and volunteer details |
| 13 Subscriptions and payments | Plans, subscribe, change, renew, cancel, auto-renew, simulated payments, refunds, job quota |
| 14 Support | Tickets, conversation, agent queue, internal notes, billing tickets with payment |
| Extras | Admin console, role-aware AI assistant (Groq), light and dark theme |
