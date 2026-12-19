# Outline for the written report

A suggested structure with the material to reuse. Adjust to your course requirements.

| Chapter | Content | Where to take it from |
|---|---|---|
| 1 Introduction | Problem, goals, scope, users and roles | `README.md` in this folder |
| 2 Requirements | Functional requirements per module; non-functional (security, integrity, usability) | The module table in `README.md`; `03_USER_GUIDE.md` |
| 3 Database design | Entities and attributes, ERD, relationships and cardinality, weak and associative entities, relational mapping, normalization, constraints | The PDFs in this folder: `Job_Portal_Complete_Database_Specification.pdf`, `Job_Portal_ERD_With_Attributes.PDF`, `Job_Portal_Relational_Mapping_Diagram.pdf`, `Normalization.pdf` |
| 4 Database implementation | Tables, keys, CHECK constraints, 50 triggers (the 28 cross-table rules), lifecycles, stored procedures, views (operational and gold analytics), indexes, seed data | `database/job_portal_Final.sql`; the rule table in `05_DATABASE_COVERAGE.md` |
| 5 System architecture | Three layers, technology choices and why, folder structure, authentication, request flow, error mapping | `02_ARCHITECTURE.md` |
| 6 Implementation | Backend (routes, middleware, transactions), frontend (pages, role-based navigation), key algorithms (job matching, subscription quota, status lifecycle) | `04_API_REFERENCE.md`; matching in `10_DESIGN_DECISIONS.md` |
| 7 User manual | Each role with screenshots | `03_USER_GUIDE.md` |
| 8 Testing | Strategy, the 9 suites, results, what is not tested | `06_TESTING.md` |
| 9 Security | Measures and known gaps | `07_SECURITY.md` |
| 10 Conclusion | What was achieved, limitations, future work | `10_DESIGN_DECISIONS.md` |
| Appendices | API reference, table coverage, demo accounts, setup guide | `04`, `05`, `03`, `01` |

## Screenshots to take (suggested list)
1. ERD and relational mapping diagrams (from the PDFs)
2. Home page and job search with filters (light and dark)
3. Job detail; apply box with screening questions
4. Seeker: My profile, Matches, My applications, Application detail with an offer
5. Employer: Dashboard with analytics, Applicants, Application review with the interview and offer panels
6. Post a job (including internship)
7. Interviews page with panel and feedback
8. Company page (offices, departments, team)
9. Recruiter page
10. Billing: plans, usage meter, payment history, failed payment message
11. Support: new ticket, conversation, agent queue with internal note and refund button
12. Admin: Overview, Users, Roles matrix, Reference data
13. Notification bell with unread count
14. AI assistant answering a question
15. Terminal output of the 9 test suites, and MySQL Workbench showing a trigger refusing a change

## Questions your examiner may ask (and where the answer is)
- *Why are the rules in triggers?* They apply to every client, including the admin page and direct SQL (`02_ARCHITECTURE.md`).
- *How are weak entities and many-to-many relationships mapped?* Surrogate keys with UNIQUE on owner plus partial key; associative tables (specification PDF, section 8).
- *How do you prevent two active subscriptions?* A partial unique index through a generated column (`05_DATABASE_COVERAGE.md`, `10_DESIGN_DECISIONS.md`).
- *Is the payment real?* No, it is simulated by design (`10_DESIGN_DECISIONS.md`).
- *What is missing?* The list in `07_SECURITY.md` and `10_DESIGN_DECISIONS.md`.
