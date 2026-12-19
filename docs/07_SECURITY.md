# Security

This is an honest account of what the project does and does not protect against. It is a university project and has not had a professional security review.

## Implemented
| Area | Measure |
|---|---|
| Passwords | Stored only as bcrypt hashes. Minimum length 8. Login returns the same message for an unknown e-mail and a wrong password, so accounts cannot be enumerated |
| Sessions | Random 256-bit token; only its SHA-256 hash is stored. Expiry after 7 days, logout ends the session at once, suspending a user revokes all their sessions, and an API restart revokes all sessions (optional setting) |
| Authorisation | Checked on the server for every sensitive action: role guards (`requireSeeker`, `requireEmployer`, `requireAdmin`) plus ownership checks (employers see only their company's data, seekers only their own, tickets only by owner or agent). Foreign records answer 403 or 404 |
| SQL injection | Every query uses placeholders. The admin reference editor can only touch tables and columns listed in a fixed whitelist |
| Business rules | 28 cross-table rules and 8 status lifecycles (application, job, membership, interview, offer, subscription, payment, ticket) are database triggers, so no route, admin action or script can break them |
| Privacy | Internal support notes are filtered out for customers; the AI assistant is read-only and scoped to the signed-in user's own data; card data is never collected or stored |
| Secrets | Database password and Groq key live in `.env` (git-ignored) and are never sent to the browser |
| Transport and input | CORS allows only the configured frontend origin; request bodies are limited to 1 MB; inputs are validated and lengths limited |
| Accounts | Admins cannot suspend themselves or remove their own admin role; the last active member of a company cannot be removed |

## Known gaps (not implemented)
1. **No rate limiting.** Login can be attempted without limit, and guests can use the AI chat without limit (which could use up the Groq quota).
2. **Database details in some error responses.** Duplicate, foreign-key and CHECK errors include the MySQL message in a `detail` field. Hide it in production.
3. **Sign-up.** No e-mail verification, accounts start active, and anyone can register a company. Company verification exists as a status but does not block posting.
4. **No security headers** (for example `helmet`) and no HTTPS. Any real deployment needs both.
5. **Token in `localStorage`.** React escapes content and no raw HTML is rendered, but an XSS flaw would expose the token. HttpOnly cookies are safer.
6. **The API connects to MySQL as `root`.** Use a dedicated user with rights on `job_portal` only.
7. **`npm run reset-passwords`** gives all accounts one known password. It refuses to run only when `NODE_ENV=production`. Never ship it to a real server.
8. **No audit log** beyond the application status history, and no password reset or two-factor login.
9. **The payment flow is simulated.** A real gateway would need webhooks, idempotency and signature checks.

## Recommended hardening before real use
Rate limiting on login, register and AI chat; `helmet`; hide database error details; stronger password rules and e-mail verification; a limited MySQL user; HTTPS; HttpOnly session cookies; remove `reset-passwords`; enforce company verification before publishing.
