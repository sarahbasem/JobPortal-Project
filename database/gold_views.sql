-- =============================================================================
-- JOB PORTAL & RECRUITMENT SYSTEM - GOLD / ANALYTICS VIEWS
-- Run this standalone on an existing `job_portal` database (MySQL 8.0.16+):
--   SOURCE C:/path/to/database/gold_views.sql
-- Safe to re-run at any time (uses CREATE OR REPLACE VIEW; does not modify data).
-- =============================================================================

USE job_portal;

-- 1. Gold View: Per-job hiring funnel, views, conversion rate, and match quality
CREATE OR REPLACE VIEW v_gold_employer_job_performance AS
SELECT
  j.job_id,
  j.company_id,
  c.company_name,
  j.job_title,
  jc.category_name,
  jt.type_name AS job_type,
  j.work_mode,
  j.publication_status,
  j.posted_at,
  j.application_deadline,
  j.number_of_openings,
  COALESCE(vc.views, 0) AS total_views,
  COALESCE(vc.applications, 0) AS total_applications,
  COALESCE(SUM(CASE WHEN s.status_name = 'Submitted'    THEN 1 ELSE 0 END), 0) AS submitted_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Under Review' THEN 1 ELSE 0 END), 0) AS under_review_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Shortlisted'  THEN 1 ELSE 0 END), 0) AS shortlisted_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Interview'    THEN 1 ELSE 0 END), 0) AS interview_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Offered'      THEN 1 ELSE 0 END), 0) AS offered_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Hired'        THEN 1 ELSE 0 END), 0) AS hired_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Rejected'     THEN 1 ELSE 0 END), 0) AS rejected_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Withdrawn'    THEN 1 ELSE 0 END), 0) AS withdrawn_count,
  ROUND(COALESCE(vc.applications, 0) * 100.0 / NULLIF(COALESCE(vc.views, 0), 0), 2) AS view_to_apply_rate_pct,
  ROUND(AVG(ms.overall_score), 1) AS avg_match_score
FROM Job_Postings j
JOIN Companies c        ON c.company_id = j.company_id
JOIN Job_Categories jc  ON jc.category_id = j.category_id
JOIN Job_Types jt       ON jt.job_type_id = j.job_type_id
LEFT JOIN v_job_conversion vc ON vc.job_id = j.job_id
LEFT JOIN Applications a      ON a.job_id = j.job_id
LEFT JOIN Application_Statuses s ON s.status_id = a.current_status_id
LEFT JOIN Match_Scores ms     ON ms.seeker_id = a.seeker_id AND ms.job_id = a.job_id
GROUP BY
  j.job_id, j.company_id, c.company_name, j.job_title,
  jc.category_name, jt.type_name, j.work_mode, j.publication_status,
  j.posted_at, j.application_deadline, j.number_of_openings,
  vc.views, vc.applications;

-- 2. Gold View: Company-level executive hiring summary
CREATE OR REPLACE VIEW v_gold_company_hiring_summary AS
SELECT
  c.company_id,
  c.company_name,
  i.industry_name,
  c.verification_status,
  COUNT(jp.job_id) AS total_jobs,
  COALESCE(SUM(CASE WHEN jp.publication_status = 'PUBLISHED' THEN 1 ELSE 0 END), 0) AS published_jobs,
  COALESCE(SUM(CASE WHEN jp.publication_status = 'DRAFT'     THEN 1 ELSE 0 END), 0) AS draft_jobs,
  COALESCE(SUM(CASE WHEN jp.publication_status = 'CLOSED'    THEN 1 ELSE 0 END), 0) AS closed_jobs,
  COALESCE(SUM(jp.total_views), 0) AS total_views,
  COALESCE(SUM(jp.total_applications), 0) AS total_applications,
  COALESCE(SUM(jp.shortlisted_count), 0) AS shortlisted_count,
  COALESCE(SUM(jp.interview_count), 0) AS interview_count,
  COALESCE(SUM(jp.offered_count), 0) AS offered_count,
  COALESCE(SUM(jp.hired_count), 0) AS hired_count,
  ROUND(
    COALESCE(SUM(jp.total_applications), 0) * 100.0
    / NULLIF(COALESCE(SUM(jp.total_views), 0), 0),
    2
  ) AS overall_conversion_rate_pct,
  (SELECT COUNT(*)
     FROM Interviews iv
     JOIN Applications a ON a.application_id = iv.application_id
     JOIN Job_Postings j ON j.job_id = a.job_id
    WHERE j.company_id = c.company_id) AS total_interviews_scheduled,
  (SELECT COUNT(*)
     FROM Offers o
     JOIN Applications a ON a.application_id = o.application_id
     JOIN Job_Postings j ON j.job_id = a.job_id
    WHERE j.company_id = c.company_id) AS total_offers_issued,
  (SELECT ROUND(
            SUM(CASE WHEN o.offer_status = 'ACCEPTED' THEN 1 ELSE 0 END) * 100.0
            / NULLIF(COUNT(*), 0),
            2)
     FROM Offers o
     JOIN Applications a ON a.application_id = o.application_id
     JOIN Job_Postings j ON j.job_id = a.job_id
    WHERE j.company_id = c.company_id) AS offer_acceptance_rate_pct
FROM Companies c
JOIN Industries i ON i.industry_id = c.industry_id
LEFT JOIN v_gold_employer_job_performance jp ON jp.company_id = c.company_id
GROUP BY c.company_id, c.company_name, i.industry_name, c.verification_status;

-- 3. Gold View: Job market demand & salary benchmarks by category
CREATE OR REPLACE VIEW v_gold_category_demand AS
SELECT
  jc.category_id,
  jc.category_name,
  p.category_name AS parent_category_name,
  (SELECT COUNT(*)
     FROM v_active_jobs aj
     JOIN Job_Postings j2 ON j2.job_id = aj.job_id
    WHERE j2.category_id = jc.category_id) AS open_jobs,
  COUNT(j.job_id) AS total_jobs,
  COALESCE(SUM(CASE WHEN j.publication_status = 'PUBLISHED'
                     AND (j.application_deadline IS NULL OR j.application_deadline >= NOW())
                    THEN j.number_of_openings ELSE 0 END), 0) AS open_positions,
  (SELECT COUNT(*)
     FROM Applications a
     JOIN Job_Postings j3 ON j3.job_id = a.job_id
    WHERE j3.category_id = jc.category_id) AS total_applications,
  ROUND(AVG(j.minimum_salary), 2) AS avg_min_salary,
  ROUND(AVG(j.maximum_salary), 2) AS avg_max_salary
FROM Job_Categories jc
LEFT JOIN Job_Categories p ON p.category_id = jc.parent_category_id
LEFT JOIN Job_Postings j   ON j.category_id = jc.category_id
GROUP BY jc.category_id, jc.category_name, p.category_name;

-- 4. Gold View: Skill demand (open jobs) vs. seeker supply
CREATE OR REPLACE VIEW v_gold_skill_demand AS
SELECT
  s.skill_id,
  s.skill_name,
  sc.category_name AS skill_category,
  (SELECT COUNT(DISTINCT js.job_id)
     FROM Job_Skills js
     JOIN v_active_jobs aj ON aj.job_id = js.job_id
    WHERE js.skill_id = s.skill_id) AS open_job_count,
  (SELECT COUNT(DISTINCT js.job_id)
     FROM Job_Skills js
     JOIN v_active_jobs aj ON aj.job_id = js.job_id
    WHERE js.skill_id = s.skill_id AND js.is_required = 1) AS required_job_count,
  (SELECT COUNT(DISTINCT ss.seeker_id)
     FROM Seeker_Skills ss
    WHERE ss.skill_id = s.skill_id) AS seeker_count,
  ROUND(
    (SELECT COUNT(DISTINCT ss.seeker_id) FROM Seeker_Skills ss WHERE ss.skill_id = s.skill_id)
    / NULLIF(
        (SELECT COUNT(DISTINCT js.job_id)
           FROM Job_Skills js
           JOIN v_active_jobs aj ON aj.job_id = js.job_id
          WHERE js.skill_id = s.skill_id),
        0
      ),
    2
  ) AS supply_to_demand_ratio
FROM Skills s
LEFT JOIN Skill_Categories sc ON sc.skill_category_id = s.skill_category_id;

-- 5. Gold View: Per-seeker application funnel, match quality & engagement
CREATE OR REPLACE VIEW v_gold_seeker_activity AS
SELECT
  js.seeker_id,
  js.user_id,
  CONCAT(u.first_name, ' ', u.last_name) AS full_name,
  u.email,
  js.current_job_title,
  js.years_of_experience,
  COUNT(a.application_id) AS total_applications,
  COALESCE(SUM(CASE WHEN s.is_terminal = 0 THEN 1 ELSE 0 END), 0) AS active_applications,
  COALESCE(SUM(CASE WHEN s.status_name = 'Shortlisted' THEN 1 ELSE 0 END), 0) AS shortlisted_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Interview'   THEN 1 ELSE 0 END), 0) AS interview_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Offered'     THEN 1 ELSE 0 END), 0) AS offered_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Hired'       THEN 1 ELSE 0 END), 0) AS hired_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Rejected'    THEN 1 ELSE 0 END), 0) AS rejected_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Withdrawn'   THEN 1 ELSE 0 END), 0) AS withdrawn_count,
  (SELECT COUNT(*) FROM Saved_Jobs sj WHERE sj.seeker_id = js.seeker_id) AS saved_jobs_count,
  ROUND(AVG(ms.overall_score), 1) AS avg_match_score,
  (SELECT COUNT(*) FROM Notifications n WHERE n.user_id = js.user_id AND n.read_at IS NULL) AS unread_notifications
FROM Job_Seekers js
JOIN Users u ON u.user_id = js.user_id
LEFT JOIN Applications a         ON a.seeker_id = js.seeker_id
LEFT JOIN Application_Statuses s ON s.status_id = a.current_status_id
LEFT JOIN Match_Scores ms        ON ms.seeker_id = a.seeker_id AND ms.job_id = a.job_id
GROUP BY
  js.seeker_id, js.user_id, u.first_name, u.last_name,
  u.email, js.current_job_title, js.years_of_experience;

-- 6. Gold View: Single-row platform-wide executive KPI snapshot
CREATE OR REPLACE VIEW v_gold_platform_overview AS
SELECT
  (SELECT COUNT(*) FROM Users WHERE account_status = 'ACTIVE') AS active_users,
  (SELECT COUNT(*) FROM Job_Seekers) AS total_seekers,
  (SELECT COUNT(*) FROM Companies WHERE verification_status = 'VERIFIED') AS verified_companies,
  (SELECT COUNT(*) FROM Companies) AS total_companies,
  (SELECT COUNT(*) FROM v_active_jobs) AS open_jobs,
  (SELECT COUNT(*) FROM Job_Postings) AS total_jobs,
  (SELECT COUNT(*) FROM Applications) AS total_applications,
  (SELECT COUNT(*) FROM Interviews) AS total_interviews,
  (SELECT COUNT(*) FROM Offers) AS total_offers,
  (SELECT COUNT(*) FROM Applications a
     JOIN Application_Statuses s ON s.status_id = a.current_status_id
    WHERE s.status_name = 'Hired') AS total_hired,
  (SELECT COUNT(*) FROM Job_Views) AS total_job_views,
  (SELECT COUNT(*) FROM Payments WHERE payment_status = 'SUCCEEDED') AS succeeded_payments_count,
  (SELECT COUNT(*) FROM Support_Tickets WHERE ticket_status IN ('OPEN', 'IN_PROGRESS', 'WAITING_USER')) AS open_support_tickets;
