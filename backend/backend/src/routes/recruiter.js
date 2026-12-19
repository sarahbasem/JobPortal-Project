// Recruiter self-service: the recruiter's profile, agency and client companies.
// Job posting, applicants and interviews for client companies work through the normal employer pages,
// because req.user.companyIds already includes every company with an active Recruiter_Clients link.
const router = require('express').Router();
const { query } = require('../db');
const { authenticate } = require('../middleware/auth');
const { notFound } = require('../utils/http');

router.use(authenticate);

router.get('/me', async (req, res) => {
  const [r] = await query('SELECT recruiter_id, recruiter_type, professional_title, years_of_experience, created_at FROM Recruiters WHERE user_id = ?', [req.user.id]);
  if (!r) throw notFound('You do not have a recruiter profile');
  const clients = await query(
    `SELECT rc.recruiter_client_id, rc.company_id, c.company_name, i.industry_name, c.verification_status, rc.start_date, rc.end_date, rc.relationship_status,
            a.agency_name, a.contact_email AS agency_email,
            (rc.relationship_status = 'ACTIVE' AND rc.start_date <= CURDATE() AND (rc.end_date IS NULL OR rc.end_date >= CURDATE())) AS authorised,
            (SELECT COUNT(*) FROM Job_Postings j WHERE j.company_id = rc.company_id AND j.posted_by_user_id = ? AND j.publication_status = 'PUBLISHED') AS my_active_jobs,
            (SELECT COUNT(*) FROM Applications ap JOIN Job_Postings j ON j.job_id = ap.job_id WHERE j.company_id = rc.company_id AND j.posted_by_user_id = ?) AS applications
       FROM Recruiter_Clients rc JOIN Companies c ON c.company_id = rc.company_id JOIN Industries i ON i.industry_id = c.industry_id
       LEFT JOIN Agencies a ON a.agency_id = rc.agency_id
      WHERE rc.recruiter_id = ? ORDER BY authorised DESC, rc.start_date DESC`, [req.user.id, req.user.id, r.recruiter_id]);
  res.json({ recruiter: r, clients });
});

module.exports = router;
