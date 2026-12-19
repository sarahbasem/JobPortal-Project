import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import JobCard from '../components/JobCard.jsx';

export default function Home() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [overview, setOverview] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/jobs?limit=6').then(setData).catch((e) => setError(e.message));
    api('/analytics/overview?limit=6').then(setOverview).catch(() => setOverview(null));
  }, []);

  const p = overview?.platform;

  return (
    <>
      <section className="hero">
        <h1>{user ? `Welcome back, ${user.firstName}` : 'Find your next opportunity'}</h1>
        <p>Browse open positions from verified companies, or post a job and find your next hire.</p>
        {!user && (
          <div className="hero-actions">
            <Link to="/register" className="btn">Create an account</Link>
            <Link to="/login" className="btn btn-outline">Log in</Link>
          </div>
        )}
      </section>

      {p && (
        <div className="kpi-grid">
          <div className="card kpi-card">
            <span className="kpi-value">{p.open_jobs}</span>
            <span className="kpi-label">Open jobs</span>
          </div>
          <div className="card kpi-card">
            <span className="kpi-value">{p.verified_companies}</span>
            <span className="kpi-label">Verified companies</span>
          </div>
          <div className="card kpi-card">
            <span className="kpi-value">{p.total_seekers}</span>
            <span className="kpi-label">Job seekers</span>
          </div>
          <div className="card kpi-card">
            <span className="kpi-value">{p.total_applications}</span>
            <span className="kpi-label">Applications</span>
          </div>
        </div>
      )}

      <h2>Latest jobs {data && <small className="muted">({data.total} open)</small>}</h2>
      {error && <p className="error">Could not load jobs: {error}</p>}
      {!data && !error && <p className="muted">Loading…</p>}
      <div className="grid">
        {data?.jobs.map((j) => <JobCard key={j.job_id} job={j} />)}
      </div>
      <p><Link to="/jobs" className="btn btn-outline">Browse all jobs →</Link></p>

      {overview && (overview.topCategories.length > 0 || overview.topSkills.length > 0) && (
        <section className="insights-section">
          <h2>Market insights</h2>
          <div className="insights-grid">
            <div className="card">
              <h3>Top hiring categories</h3>
              <ul className="insight-list">
                {overview.topCategories.map((c) => (
                  <li key={c.category_id} className="insight-row">
                    <Link to={`/jobs?category_id=${c.category_id}`}>{c.category_name}</Link>
                    <span className="muted small">
                      {c.open_jobs} open · {c.total_applications} apps
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="card">
              <h3>Most in-demand skills</h3>
              <ul className="insight-list">
                {overview.topSkills.map((s) => (
                  <li key={s.skill_id} className="insight-row">
                    <Link to={`/jobs?skill_id=${s.skill_id}`}>{s.skill_name}</Link>
                    <span className="muted small">
                      {s.open_job_count} open jobs · {s.seeker_count} seekers
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
