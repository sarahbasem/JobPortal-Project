import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { shortDate } from '../format.js';

function Bar({ label, value }) {
  return (
    <div className="mbar">
      <span className="small">{label}</span>
      <div className="meter"><div className="meter-fill" style={{ width: `${Math.round(value)}%` }} /></div>
      <span className="small">{Math.round(value)}%</span>
    </div>
  );
}

/** Best matches between the seeker's profile and the open jobs (rule-based scores stored in Match_Scores). */
export default function Matches() {
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(() => api('/matching/mine').then(setItems).catch((e) => setError(e.message)), []);

  const refresh = useCallback(async () => {
    setBusy(true); setError('');
    try { await api('/matching/refresh', { method: 'POST' }); await load(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }, [load]);
  useEffect(() => { refresh(); }, [refresh]); // always show scores that match the current profile

  return (
    <div className="profile">
      <div className="page-head">
        <h2>Jobs that match you</h2>
        <button className="btn btn-outline" disabled={busy} onClick={refresh}>{busy ? 'Calculating…' : 'Recalculate'}</button>
      </div>
      <p className="muted small">The score combines your skills (60%), your experience (25%) and your work-mode preference (15%). Add skills and preferences in <Link to="/profile">My profile</Link> to improve it.</p>
      {error && <p className="error">{error}</p>}
      {!items && !error && <p className="muted">Calculating your matches…</p>}
      {items?.length === 0 && <p className="muted">No open jobs to match right now.</p>}
      <div className="list">
        {items?.map((m) => (
          <div key={m.job_id} className="card">
            <div className="page-head">
              <div>
                <h3 style={{ margin: 0 }}><Link to={`/jobs/${m.job_id}`}>{m.job_title}</Link></h3>
                <p className="company">{m.company_name} · {m.work_mode.charAt(0) + m.work_mode.slice(1).toLowerCase()}</p>
              </div>
              <div className="match-score">{Math.round(m.overall_score)}%</div>
            </div>
            <Bar label="Skills" value={m.skills_score} />
            <Bar label="Experience" value={m.experience_score} />
            <Bar label="Work mode" value={m.location_score} />
            {m.missing_skills.length > 0 && <p className="small" style={{ marginBottom: 0 }}>Required skills you do not have yet: {m.missing_skills.map((s) => <span key={s} className="tag tag-warn" style={{ marginRight: 4 }}>{s}</span>)}</p>}
            {m.applied && <p className="muted small" style={{ marginBottom: 0 }}>You already applied to this job.</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
