import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import StatusBadge from '../components/StatusBadge.jsx';
import { shortDate } from '../format.js';

export default function MyApplications() {
  const [apps, setApps] = useState(null);
  const [activity, setActivity] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api('/applications/mine').then(setApps).catch((e) => setError(e.message));
    api('/analytics/seeker').then(setActivity).catch(() => setActivity(null));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function withdraw(id) {
    if (!confirm('Withdraw this application? This cannot be undone.')) return;
    setError('');
    try {
      await api(`/applications/${id}/withdraw`, { method: 'POST' });
      load();
    } catch (e) { setError(e.message); }
  }

  return (
    <>
      <h2>My applications</h2>
      {error && <p className="error">{error}</p>}

      {activity && (
        <div className="kpi-grid">
          <div className="card kpi-card">
            <span className="kpi-value">{activity.total_applications}</span>
            <span className="kpi-label">Total applied</span>
          </div>
          <div className="card kpi-card">
            <span className="kpi-value">{activity.active_applications}</span>
            <span className="kpi-label">Active</span>
          </div>
          <div className="card kpi-card">
            <span className="kpi-value">{activity.shortlisted_count}</span>
            <span className="kpi-label">Shortlisted</span>
          </div>
          <div className="card kpi-card">
            <span className="kpi-value">{activity.interview_count}</span>
            <span className="kpi-label">Interviews</span>
          </div>
          <div className="card kpi-card">
            <span className="kpi-value">{activity.offered_count}</span>
            <span className="kpi-label">Offers</span>
          </div>
          <div className="card kpi-card">
            <span className="kpi-value">{activity.saved_jobs_count}</span>
            <span className="kpi-label">Saved jobs</span>
          </div>
          {activity.avg_match_score != null && (
            <div className="card kpi-card">
              <span className="kpi-value">{Number(activity.avg_match_score).toFixed(0)}%</span>
              <span className="kpi-label">Avg match</span>
            </div>
          )}
        </div>
      )}

      {!apps && !error && <p className="muted">Loading…</p>}
      {apps?.length === 0 && <p className="muted">You haven't applied to any jobs yet. <Link to="/jobs">Browse jobs</Link></p>}
      <div className="list">
        {apps?.map((a) => (
          <div key={a.application_id} className="card row-card">
            <div>
              <h3><Link to={`/applications/${a.application_id}`}>{a.job_title}</Link></h3>
              <p className="company">{a.company_name}</p>
              {a.pending_offers > 0 && <p><span className="badge status-offered">Offer waiting for your answer</span></p>}
              {a.upcoming_interviews > 0 && <p><span className="badge status-interview">Upcoming interview</span></p>}
              <p className="muted small">Applied {shortDate(a.applied_at)} · last update {shortDate(a.last_updated_at)}</p>
            </div>
            <div className="right">
              <StatusBadge status={a.status} />
              {!a.is_terminal && (
                <button className="btn btn-outline" onClick={() => withdraw(a.application_id)}>Withdraw</button>
              )}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
