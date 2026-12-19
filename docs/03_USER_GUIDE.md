# User guide

All demo accounts use the password **`Password123!`** (after `npm run reset-passwords`).

| Role | Account | Notes |
|---|---|---|
| Job seeker | `aya.mahmoud@mail.example.com` | On the Seeker Global Yearly plan |
| Job seeker | `youssef.ibrahim@mail.example.com`, `mostafa.ahmed@mail.example.com` | Other seekers |
| Employer (NileStack Technologies) | `dina.mansour@nilestack.example.com` | HR Manager. Jobs 1, 2, 21 |
| Employer and recruiter (PayBridge FinTech) | `rana.tewfik@paybridge.example.com` | Company member and recruiter. Jobs 3, 4, 22 |
| Employer (PayBridge FinTech) | `sherif.nabil@paybridge.example.com` | HR Manager, useful as an interview panelist |
| Recruiter | `bassem.lotfy@nilestack.example.com` | Recruiter linked to NileStack, not a company member |
| Support agent | `tarek.hassan@jobportal.example.com` | Also `nourhan.samir@…`, `hossam.gamal@…` |
| Admin | `karim.elsayed@jobportal.example.com` | Also `mona.abdelrahman@…` |
| Past-due subscription | `abdelrahman.saeed@mail.example.com` | Shows the overdue warning on Billing |

An employer can only see applications for their own company's jobs. To test the flow, a seeker has to apply to a job of that company.

## Visitor (not signed in)
- **Home** and **Jobs**: search by keyword, category, job type, experience level, work mode and minimum salary; open a job to read the description, requirements, skills, benefits and locations.
- **Register** as a job seeker, or as an employer (this also creates the company).
- The **AI assistant** (chat bubble) answers questions about open jobs and the market.

## Job seeker
| Screen | What you can do |
|---|---|
| **My profile** | Basic information and visibility; skills with level and years; work experience; education; certifications; languages (a native language is always Fluent); resumes (name and link, choose a default); job preferences (type, category, work mode, salary range with currency, relocation) |
| **Jobs / job detail** | Save a job; apply with a resume, a cover letter and answers to the screening questions |
| **My applications** | Status of every application, badges for "Offer waiting" and "Upcoming interview" |
| **Application detail** | Timeline, interviews with join link or location, **accept or decline an offer**, add or remove supporting documents (links) |
| **Interviews** | Your interviews |
| **Matches** | Open jobs ranked by how well they fit your skills, experience and work mode, with the required skills you are missing. The scores are recalculated each time you open the page |
| **Saved** | Your bookmarked jobs |
| **Billing** | Choose, switch, renew or cancel a job seeker plan; payment history |
| **Support** | Open a ticket (billing tickets can include one of your payments); follow the conversation; close or reopen |
| Notification bell | Status changes, interviews, offers, support replies, billing events |

## Employer (company member) and linked recruiter
| Screen | What you can do |
|---|---|
| **Dashboard** | Your jobs, applicant counts and analytics (views, applications, conversion) |
| **Post a job** | Full-time, part-time, contract, internship and volunteering roles; skills, requirements, benefits, locations, screening questions; save as draft or publish (limited by the plan's job quota) |
| **Applicants** | The candidates of a job with their match score; open one to review |
| **Application review** | Candidate profile, resume, answers, documents; move the status (Under review, Shortlisted, Rejected, Hired); **schedule interviews** with panelists; mark them completed, no-show or cancelled; submit **feedback**; **issue, withdraw offers** |
| **Interviews** | The company's interviews; accept or decline a panel invitation; give feedback after an interview is completed |
| **Company** | Edit the company profile, offices (one headquarters), departments and team (add a person by e-mail, change department, remove). Recruiters can view but not change |
| **Billing** | Employer plans with the active-jobs meter |
| **Support**, bell, AI assistant | As above. The assistant answers about your own company's pipeline |

## Recruiter
Open **Recruiter** to see your profile, your agency and every client company with its dates and whether the link is currently authorised. For an authorised client you use the normal employer screens (dashboard, post a job, applicants, interviews). The administrator creates the client links.

## Support agent
Open **Support**, then **Support queue**: all tickets, urgent first, filtered by all, unassigned or assigned to you. In a ticket you can take it, reply, write **internal notes** (hidden from the customer), change the status (In progress, Waiting for user, Resolved, Closed) and the priority, and **refund the linked payment** on a billing ticket.

## Admin
The **Admin** page has eight tabs:
| Tab | Purpose |
|---|---|
| Overview | Counts of users, companies, jobs, applications, interviews, offers, subscriptions and tickets by status; revenue collected and refunded; newest users |
| Users | Search and filter; suspend, reactivate or deactivate (this also ends their sessions); add or remove roles |
| Companies | Verify or reject a company (members are notified) |
| Jobs | Publish, close or archive any job |
| Payments | All payments with refund, and all subscriptions |
| Roles | A permission matrix: tick which permission each role has |
| Recruiters | Link recruiters to companies (agency rule enforced), end links, create recruiter profiles |
| Reference data | Add, edit and delete industries, job categories, job types, experience levels, skills and categories, synonyms, benefits, interview types, languages, currencies, countries, cities, agencies, subscription plans, notification templates, permissions and roles |

You cannot suspend yourself or remove your own Admin role.
