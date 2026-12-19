import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { shortDate } from '../format.js';

// Allowed publication transitions (Appendix D) -> button label
const ACTIONS = {
  DRAFT: [['PUBLISHED', 'Publish'], ['ARCHIVED', 'Archive']],
  PUBLISHED: [['CLOSED', 'Close'], ['ARCHIVED', 'Archive']],
  CLOSED: [['PUBLISHED', 'Reopen'], ['ARCHIVED', 'Archive']],
  ARCHIVED: [],
};

export default function EmployerDashboard() {
  const [jobs, setJobs] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api('/employer/jobs').then(setJobs).catch((e) => setError(e.message));
    api('/analytics/employer').then(setAnalytics).catch(() => setAnalytics(null));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function changeStatus(job, status) {
    setError('');
    try {
      await api(`/jobs/${job.job_id}/status`, { method: 'PATCH', body: { publication_status: status } });
      load();
    } catch (e) { setError(e.message); }
  }

  const jobMetrics = new Map((analytics?.jobs || []).map((j) => [j.job_id, j]));
  const totals = (analytics?.companies || []).reduce(
    (acc, c) => ({
      views: acc.views + Number(c.total_views || 0),
      applications: acc.applications + Number(c.total_applications || 0),
      shortlisted: acc.shortlisted + Number(c.shortlisted_count || 0),
      interviews: acc.interviews + Number(c.interview_count || 0),
      offers: acc.offers + Number(c.offered_count || 0),
      hired: acc.hired + Number(c.hired_count || 0),
    }),
    { views: 0, applications: 0, shortlisted: 0, interviews: 0, offers: 0, hired: 0 },
  );
  const conversionPct = totals.views > 0
    ? ((totals.applications / totals.views) * 100).toFixed(1)
    : '0.0';

  return (
    <>
      <div className="page-head">
        <h2>Employer dashboard</h2>
        <Link to="/employer/jobs/new" className="btn">+ Post a job</Link>
      </div>
      {error && <p className="error">{error}</p>}

      {analytics && (
        <div className="kpi-grid">
          <div className="card kpi-card">
            <span className="kpi-value">{totals.views}</span>
            <span className="kpi-label">Job views</span>
          </div>
          <div className="card kpi-card">
            <span className="kpi-value">{totals.applications}</span>
            <span className="kpi-label">Applications</span>
          </div>
          <div className="card kpi-card">
            <span className="kpi-value">{conversionPct}%</span>
            <span className="kpi-label">View-to-apply</span>
          </div>
          <div className="card kpi-card">
            <span className="kpi-value">{totals.shortlisted}</span>
            <span className="kpi-label">Shortlisted</span>
          </div>
          <div className="card kpi-card">
            <span className="kpi-value">{totals.interviews}</span>
            <span className="kpi-label">Interviews</span>
          </div>
          <div className="card kpi-card">
            <span className="kpi-value">{totals.offers} / {totals.hired}</span>
            <span className="kpi-label">Offered / Hired</span>
          </div>
        </div>
      )}

      {!jobs && !error && <p className="muted">Loading…</p>}
      {jobs?.length === 0 && <p className="muted">No jobs yet. Post your first one.</p>}
      <div className="list">
        {jobs?.map((j) => {
          const m = jobMetrics.get(j.job_id);
          const views = m ? m.total_views : j.views;
          const conv = m && m.view_to_apply_rate_pct != null ? `${Number(m.view_to_apply_rate_pct).toFixed(1)}%` : null;
          return (
            <div key={j.job_id} className="card row-card">
              <div>
                <h3><Link to={`/jobs/${j.job_id}`}>{j.job_title}</Link></h3>
                <p className="company">{j.company_name}</p>
                <p className="muted small">
                  <span className={`badge pub-${j.publication_status.toLowerCase()}`}>{j.publication_status}</span>{' '}
                  {j.posted_at ? `Posted ${shortDate(j.posted_at)}` : 'Not published yet'}
                  {j.application_deadline ? ` · deadline ${shortDate(j.application_deadline)}` : ''}
                  {typeof views === 'number' ? ` · ${views} views` : ''}
                  {conv ? ` · ${conv} apply rate` : ''}
                </p>
              </div>
              <div className="right">
                <Link to={`/employer/jobs/${j.job_id}/applications`} className="btn btn-outline">
                  Applicants ({j.applications})
                </Link>
                {ACTIONS[j.publication_status].map(([status, label]) => (
                  <button key={status} className="btn btn-outline" onClick={() => changeStatus(j, status)}>{label}</button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
