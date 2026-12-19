# Architecture

## Layers
```mermaid
flowchart LR
  B[Browser<br/>React 19 + React Router] -- "JSON over HTTP<br/>Bearer token" --> A[Express 5 API<br/>routes + middleware]
  A -- "mysql2, parameterised SQL<br/>transactions" --> D[(MySQL 8<br/>63 tables, 50 triggers,<br/>procedures, views)]
  A -. "tool calls, read-only views" .-> G[Groq LLM API]
```
- **Database first.** Business rules live in the database (CHECK constraints, 50 triggers, status lifecycles, partial unique indexes). The API cannot bypass them, and the same rules protect the admin console and direct SQL.
- **API.** Thin route files, one per area. They check *who* may do something, run parameterised queries, and add notifications. They do not repeat rules the database already enforces. A refused rule comes back as HTTP 403 or 422 with the rule text.
- **Frontend.** One page per screen, shared components, a single `api.js` that adds the token and handles expired sessions.

## Folder layout
```
database/                 job_portal_Final.sql (schema, triggers, procedures, views, demo data), gold_views.sql
backend/backend/src/
  app.js, server.js, startup.js, db.js
  middleware/auth.js      sessions, authenticate, optionalAuth, requireSeeker/Employer/Admin
  utils/http.js           HttpError, input helpers, MySQL error to HTTP mapping
  routes/                 18 route files (see 04_API_REFERENCE.md)
backend/backend/tests/    9 suites          scripts/  reset-passwords, generate-docs
frontend/frontend/src/
  api.js, AuthContext.jsx, App.jsx (routes)
  pages/ (21)   components/ (15)   styles.css
docs/                     this documentation
```

## Authentication and sessions
```mermaid
sequenceDiagram
  participant U as Browser
  participant A as API
  participant D as MySQL
  U->>A: POST /api/auth/login (email, password)
  A->>D: read Users (bcrypt hash)
  A->>D: INSERT User_Sessions (SHA-256 of a random token)
  A-->>U: { token }
  U->>A: any request, Authorization: Bearer token
  A->>D: find ACTIVE, unexpired session by token hash
  A-->>U: data (or 401, and the browser returns to the login page)
```
- The token is 32 random bytes. Only its SHA-256 hash is stored, so a database leak does not expose usable tokens.
- A session ends on logout, after `SESSION_DAYS`, when an admin suspends the user, and (optionally) when the API restarts.
- `req.user` carries `id`, `roles`, `seekerId` and `companyIds`. `companyIds` contains every company the user belongs to as an active member plus every company where a recruiter link is active and inside its dates. This one list drives all employer authorisation.

## How a request is protected
1. `authenticate` resolves the session, or the request stops with 401.
2. A role guard (`requireSeeker`, `requireEmployer`, `requireAdmin`) or an ownership check follows. Examples: an application's company must be in `req.user.companyIds`; a ticket belongs to its owner or to an agent; a subscription is invisible to anyone but its owner (404, not 403).
3. SQL runs with placeholders only. Multi-step changes run in a transaction.
4. Database triggers make the final decision on cross-table rules. MySQL signals (SQLSTATE 45000) become 403 or 422, duplicate keys 409, foreign-key and CHECK failures 400.

## Main workflows
```mermaid
stateDiagram-v2
  [*] --> Submitted: seeker applies (sp_submit_application)
  Submitted --> UnderReview
  UnderReview --> Shortlisted
  Shortlisted --> Interview: employer schedules an interview
  Interview --> Offered: employer issues an offer
  Offered --> Hired: candidate accepted, employer confirms
  Submitted --> Rejected
  UnderReview --> Rejected
  Shortlisted --> Rejected
  Interview --> Rejected
  Offered --> Rejected
  Submitted --> Withdrawn
  Offered --> Withdrawn
  Hired --> [*]
  Rejected --> [*]
  Withdrawn --> [*]
```
Every status change goes through the stored procedure `sp_change_application_status`, which checks the lifecycle, writes `Application_Status_History` and keeps `Applications.current_status_id` equal to the latest history row (rule C13).

Other lifecycles enforced by the database: job posting (Draft, Published, Closed, Archived), company membership, interview, offer, subscription, payment and support ticket.

## Subscriptions and payments
- No real gateway exists. `DemoPay` creates the payment, which succeeds immediately; a development-only switch simulates a failure. No card data is ever received.
- One ACTIVE plan per user and audience (partial unique index). Changing plan cancels the old one first.
- `Subscription_Plans.max_active_jobs` limits an employer's published jobs. Trigger C23 refuses the publish beyond the limit.
- Refunds are all-or-nothing and cancel the plan period they paid for.

## Job matching
`Match_Scores` holds one latest score per seeker and job, computed by `POST /api/matching/refresh`:
overall = 0.60 x skills + 0.25 x experience + 0.15 x work mode (details in 10_DESIGN_DECISIONS.md).

## AI assistant
The chat widget calls `POST /api/ai/chat`. The server sends the question to Groq together with a fixed set of read-only "tools" (queries over the gold views). The model can only call those tools, the tools filter by the signed-in user (an employer sees only their own company), and the Groq key never leaves the server. Guests get public job and market information only.

## Frontend structure
- `App.jsx` declares routes. `ProtectedRoute` guards by login and role.
- `AuthContext` loads the user (`/auth/me`) and exposes `isSeeker`, `isEmployer`, `isAgent`, `isAdmin`, `isRecruiter`. An `auth-expired` event from `api.js` logs the user out of the UI when the server rejects the token.
- The notification bell polls every 30 seconds.
- Light and dark themes use CSS variables. The toggle in the navbar sets `data-theme` on the page and remembers the choice in the browser.
