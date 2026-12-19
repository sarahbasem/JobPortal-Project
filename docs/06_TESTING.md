# Testing

The back end has **9 automated suites with 289 checks**. They call the real API against the real MySQL database, so they also exercise the triggers, constraints and lifecycles. All passed on a freshly loaded `job_portal_Final.sql`.

## Run the tests
```
cd backend/backend
npm test                # core flows (58)
npm run test:profile    # seeker profile (17)
npm run test:hiring     # interviews, feedback, offers (36)
npm run test:startup    # session clean-up on start (7)
npm run test:support    # support tickets (31)
npm run test:billing    # plans, payments, quota (35)
npm run test:admin      # admin console (54)
npm run test:company    # company, offices, team (27)
npm run test:extras     # matching, recruiter, documents, requirements (24)
```
Prerequisites: MySQL running, `.env` set, `npm run reset-passwords` done. The suites start the API themselves (no need to run the server). They change demo data (they create users, tickets, payments, subscriptions), so reload the SQL file for a clean state.

## Results
| Suite | Checks | Result |
|---|---|---|
| core (`npm test`) | 58 | passed |
| profile | 17 | passed |
| hiring | 36 | passed |
| startup | 7 | passed |
| support | 31 | passed |
| billing | 35 | passed |
| admin | 54 | passed |
| company | 27 | passed |
| extras | 24 | passed |
| **Total** | **289** | **all passed** |

## What each suite proves
| Suite | Main things it proves |
|---|---|
| core | Health and reference lists; job search and filters (bad filter value refused); analytics endpoints; wrong password and missing token refused; job detail; applying requires the mandatory screening answers (C16), duplicates refused; seeker, employer and other-company access separation; the application status lifecycle (invalid and terminal moves refused, shortlisting creates the shortlist row, history and notifications); withdrawal; registration rules (weak password, duplicate e-mail, role assigned by trigger C1, employer plus company); posting jobs including internship and volunteering rules (C7, C20); closing jobs and the job lifecycle; logout invalidates the token |
| profile | Add and delete skills, experience, education, certifications, languages, preferences; one default resume; a native language must be fluent; salary needs a currency; a resume used by an application cannot be deleted |
| hiring | No interview before shortlisting; interview rules (times, video link, location); outsiders cannot be panelists; panel and feedback visibility; feedback only after completion and once per panelist; offers need an interview; one pending offer; accept, decline, withdraw; hired at the end; notifications |
| startup | After an API restart old tokens return 401, new logins work, the behaviour can be switched off |
| support | Ticket creation rules (urgent only by agents, payment only on billing tickets and only your own); owner versus agent visibility; internal notes hidden; automatic status moves; invalid transitions refused; closed tickets are final |
| billing | Public price list; audience rules; free plan creates no payment; failed payment changes nothing; plan change cancels the old plan; renew extends the period; other users' subscriptions are invisible; refunds only by agents or admins and only once; the plan's job quota blocks publishing (C23) |
| admin | Only admins get in (401 and 403 otherwise); statistics; suspension ends sessions at once; roles; permission matrix; verification with notifications; job moderation lifecycle; payments and subscriptions; the generic reference editor (required fields, duplicates, foreign-key options, in-use rows cannot be deleted, plans cannot be deleted, C9); recruiter links (C4) |
| company | Only members edit the company; one headquarters; duplicate offices and departments refused; member rules (C2, no duplicates, removed members cannot return, the last member cannot be removed) |
| extras | Match score arithmetic (four scenarios); one score per published job and no duplicates on recalculation; best matches sorted; recruiter profile; job requirements stored; application documents (rules, ownership, closed applications) |

## Test design notes
- Each suite picks its own demo users from the database and starts from a known state, so suites can be re-run.
- Checks are named after the rule they verify, which makes the output readable as a test report.
- Not covered by automation: the screens themselves (no browser tests), the Groq assistant (needs a key and network), and load or security penetration testing. See `07_SECURITY.md` and the manual test steps in `09_DEMO_SCRIPT.md`.
