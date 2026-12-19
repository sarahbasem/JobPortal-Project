import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { shortDate, cap } from '../format.js';

/** Recruiter profile and the companies the recruiter works for. Posting jobs and reviewing applicants for these companies uses the normal employer pages. */
export default function Recruiter() {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api('/recruiter/me').then(setD).catch((e) => setError(e.message)); }, []);

  if (!d) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;
  const { recruiter: r, clients } = d;
  return (
    <div className="profile">
      <h2>Recruiter</h2>
      <section className="card profile-section">
        <h3>My profile</h3>
        <p><strong>{r.professional_title || 'Recruiter'}</strong> <span className="tag">{cap(r.recruiter_type)}</span></p>
        <p className="muted small">{r.years_of_experience != null ? `${r.years_of_experience} years of experience · ` : ''}Profile created {shortDate(r.created_at)}</p>
      </section>
      <section className="card profile-section">
        <h3>My client companies</h3>
        <p className="muted small">You can post jobs and manage applicants for companies where your link is active and inside its dates. Links are managed by the administrator.</p>
        {clients.length === 0 && <p className="muted">You have no client companies yet.</p>}
        {clients.map((c) => (
          <div key={c.recruiter_client_id} className="entry">
            <div>
              <strong>{c.company_name}</strong> <span className="muted">· {c.industry_name}</span>
              <div className="muted small">
                {shortDate(c.start_date)} – {c.end_date ? shortDate(c.end_date) : 'open-ended'}{c.agency_name ? ` · via ${c.agency_name}` : ''}
                {` · ${c.my_active_jobs} active job${c.my_active_jobs === 1 ? '' : 's'} posted by you · ${c.applications} application${c.applications === 1 ? '' : 's'}`}
              </div>
            </div>
            <div className="inline" style={{ marginTop: 0 }}>
              <span className={`badge ${c.authorised ? 'status-hired' : 'status-withdrawn'}`}>{c.authorised ? 'Authorised' : cap(c.relationship_status)}</span>
              {c.authorised && <Link className="btn btn-outline" to="/employer">Open dashboard</Link>}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
