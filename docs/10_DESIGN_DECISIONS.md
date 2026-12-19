# Design decisions, assumptions and limitations

## Decisions that shape the behaviour
| Topic | Decision | Reason |
|---|---|---|
| Business rules | Enforced by database triggers, CHECK constraints and unique indexes, not only in code | One source of truth for every client |
| Application status | Changed only through `sp_change_application_status`, which writes the history | Keeps `current_status_id` and the timeline consistent (rule C13) |
| Interview and offer stages | Scheduling an interview moves Shortlisted to Interview; issuing an offer moves Interview to Offered; accepting an offer does not hire, the employer confirms with Hired | Prevents status moves without the matching record |
| Deleting | Business records are never hard-deleted (applications, offers, payments, users); they are closed, withdrawn, refunded or deactivated | Auditability; foreign keys are RESTRICT |
| One membership per person and company | A removed member cannot be added again | The specification keeps one membership row (status changes, no new rows) |
| Subscriptions | One per user and audience; changing plan cancels the old one; employer with no plan has no job limit; job seeker plans carry no job limit | Specification rules C22 and C23 |
| Payments | Simulated by `DemoPay`; free plans create no payment; refunds are all-or-nothing and cancel the plan period they paid for | No real gateway available; the specification forbids partial refunds without a refunds table |
| Resume files | A resume is a name plus a link, not an uploaded file | File storage was out of scope |
| Reference data | Maintained by an admin editor driven by a fixed whitelist of tables and columns | Covers 18 tables without 18 separate screens |
| Notifications | Written directly by the code with the text rendered at that moment; the template table is maintained in the admin console but not yet used to render messages | Simplicity; `template_id` is optional in the schema |

## Job matching algorithm (`rules-v1`)
Scores are 0 to 100 and stored in `Match_Scores`, one row per seeker and job.

| Part | Rule |
|---|---|
| Skills (weight 60%) | For each skill of the job, weight = importance (1 to 5), doubled if required. A skill the seeker has counts fully; if the seeker's level is below the job's minimum it counts half; a missing skill counts zero. Score = earned weight / total weight. A job with no skills scores 50 |
| Experience (25%) | Seeker's years against the job's minimum and maximum years (or its experience level). At least the minimum: 100 (85 if more than 3 years above the maximum). Below the minimum: years / minimum. No requirement: 80 |
| Work mode (15%) | Remote job: 100. The seeker's preferred work mode equals the job's: 80. Willing to relocate: 60. Otherwise 40. (The seeker profile has no home city, so this part is a simplification) |
| Overall | 0.60 x skills + 0.25 x experience + 0.15 x work mode |

## Limitations
- No real payment gateway, e-mail or SMS delivery; notifications are in-app only.
- No file upload for resumes and documents (links only).
- No password reset, e-mail verification or two-factor login.
- Match scores are rule-based, not learned, and are recalculated on request for the signed-in seeker.
- Currencies are never converted; revenue is shown per currency.
- The interface is English only and was not tested on screen readers.
- The automated tests cover the back end; the screens have no browser tests.
- Security gaps are listed in `07_SECURITY.md`.
- The `frontend/frontend/src/styles/` folder, `ThemeContext.jsx` and a few components (`Avatar`, `StatCard`, `Skeleton`, `EmptyState`, `Footer`, `ErrorBanner`) describe a redesign that is not connected to the running app; the app uses `styles.css`.

## Future work
Real payment gateway with webhooks; file storage for resumes and documents; e-mail notifications and templates in use; saved searches and job alerts; messaging between candidate and recruiter; company reviews; interview scheduling with availability; a learned ranking model; browser end-to-end tests; the security hardening list.

## Assumptions inherited from the specification
Enumeration values, status transitions, score scales (interview 1 to 5, importance 1 to 5, match 0 to 100), "active job means published" and duplicate-application rules are the proposed defaults of the database specification (section 3.3) and should be confirmed with the project team.
