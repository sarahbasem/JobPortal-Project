# Demo script (about 12 minutes)

**Preparation:** reload `database/job_portal_Final.sql`, run `npm run reset-passwords`, start both servers. Use one normal window and one private window (a browser keeps one login per window type). Password for all accounts: `Password123!`.

| # | Who | Do this | Show |
|---|---|---|---|
| 1 | Visitor | Open Home, search "backend", open a job | Search, filters, job detail with skills, requirements and benefits |
| 2 | Aya (seeker) | Log in. Open **My profile**, add a skill and a language. Open **Matches** | Profile management; match scores with the missing required skills |
| 3 | Aya | Open a **PayBridge** job (for example FinTech Financial Analyst), save it, **apply** and answer the two required questions | Screening questions, resume choice |
| 4 | Rana (employer, private window) | Log in. Open **Dashboard**, then the job, then Aya's application | Analytics, applicant list with match score |
| 5 | Rana | Move to Under review, then Shortlisted | Status history and notifications |
| 6 | Aya | Watch the **bell** (within 30 seconds) | Live notification |
| 7 | Rana | **Schedule interview**: future date, video link, add Sherif as panelist | Interview rules, panel |
| 8 | Aya | **Interviews** page, then the application detail. Add a supporting document | Candidate view |
| 9 | Rana | Mark the interview **Completed**, submit **feedback**, **Issue offer** with salary | Interview and offer workflow |
| 10 | Aya | Open the application, **accept** the offer | Accept flow |
| 11 | Rana | **Move to Hired** | End of the pipeline |
| 12 | Rana | **Company**: add an office and a department, add a team member by e-mail | Company management |
| 13 | Aya | **Billing**: tick "simulate a failed payment", pay, see the error and unchanged plan; pay again and switch plan | Plans and payments |
| 14 | Aya | **Support**: new billing ticket attaching that payment | Ticket creation |
| 15 | Tarek (agent) | **Support queue**, open the ticket, reply, add an **internal note**, click **Refund payment** | Agent tools, refund |
| 16 | Aya | Reload the ticket (no internal note visible), open Billing (payment refunded, plan cancelled) | Privacy and consequences |
| 17 | Karim (admin) | **Admin**: Overview, suspend a user (their session ends at once), verify a company, tick a permission in **Roles**, add a benefit in **Reference data** | Administration |
| 18 | Any | Restart the backend | Everyone is logged out (security feature) |
| 19 | Any | Toggle dark mode; ask the AI assistant "Which skills are most in demand?" (needs a Groq key) | Theme and AI |

**Talking points:** the rules (one pending offer, no interview on a closed application, plan job quota, agency recruiters) are enforced by database triggers, so they hold everywhere; 289 automated checks cover the flows; payments are simulated by design.
