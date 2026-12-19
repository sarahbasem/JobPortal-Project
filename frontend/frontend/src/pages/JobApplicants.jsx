import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import StatusBadge from '../components/StatusBadge.jsx';
import { shortDate } from '../format.js';

const ORDER = ['Submitted', 'Under Review', 'Shortlisted', 'Interview', 'Offered', 'Hired', 'Rejected', 'Withdrawn'];

export default function JobApplicants() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || '';
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api(`/employer/jobs/${id}/applications${status ? `?status=${encodeURIComponent(status)}` : ''}`)
      .then((d) => { setData(d); setError(''); })
      .catch((e) => setError(e.message));
  }, [id, status]);

  const counts = Object.fromEntries((data?.summary || []).map((s) => [s.status, s.count]));
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const pick = (s) => (s ? setParams({ status: s }) : setParams({}));

  return (
    <>
      <Link to="/employer" className="muted">← Dashboard</Link>
      <h2>Applicants{data ? ` – ${data.job.job_title}` : ''}</h2>
      {error && <p className="error">{error}</p>}
      {data && (
        <>
          <div className="chips">
            <button className={`chip ${!status ? 'active' : ''}`} onClick={() => pick('')}>All ({total})</button>
            {ORDER.filter((s) => counts[s]).map((s) => (
              <button key={s} className={`chip ${status === s ? 'active' : ''}`} onClick={() => pick(s)}>{s} ({counts[s]})</button>
            ))}
          </div>
          {data.applications.length === 0 && <p className="muted">No applicants here yet.</p>}
          <div className="list">
            {data.applications.map((a) => (
              <Link key={a.application_id} to={`/employer/applications/${a.application_id}`} className="card row-card job-card">
                <div>
                  <h3>{a.first_name} {a.last_name}</h3>
                  <p className="muted">{a.current_job_title || 'No title'} · {a.years_of_experience ?? 0} yrs experience</p>
                  <p className="muted small">Applied {shortDate(a.applied_at)}</p>
                </div>
                <div className="right">
                  {a.match_score != null && <span className="match" title="Match score">{Math.round(a.match_score)}%</span>}
                  <StatusBadge status={a.status} />
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </>
  );
}
