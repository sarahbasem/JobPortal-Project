import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { InterviewCard, InterviewStatus, dateTime } from '../components/HiringPanels.jsx';

const mode = (m) => ({ IN_PERSON: 'In person', VIDEO: 'Video call', PHONE: 'Phone' }[m] || m);

/** Interviews: as a candidate (yours) and as an employer (the company's, where you can manage and give feedback). */
export default function Interviews() {
  const { isSeeker, isEmployer } = useAuth();
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => { api('/interviews').then(setD).catch((e) => setError(e.message)); }, []);
  useEffect(() => { load(); }, [load]);

  if (!d) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;
  return (
    <div className="profile">
      <h2>Interviews</h2>
      {isSeeker && (
        <section>
          <h3>My interviews</h3>
          {d.asCandidate.length === 0 && <p className="muted">You have no interviews yet.</p>}
          <div className="list">
            {d.asCandidate.map((i) => (
              <div key={i.interview_id} className="card row-card">
                <div>
                  <h3 style={{ margin: 0 }}><Link to={`/applications/${i.application_id}`}>{i.job_title}</Link></h3>
                  <p className="company">{i.company_name} · {i.type_name}</p>
                  <p className="muted small">{dateTime(i.scheduled_start)} · {mode(i.interview_mode)}{i.location_text ? ` · ${i.location_text}` : ''}</p>
                  {i.meeting_url && <p className="small"><a href={i.meeting_url} target="_blank" rel="noreferrer">Join link</a></p>}
                </div>
                <InterviewStatus s={i.interview_status} />
              </div>
            ))}
          </div>
        </section>
      )}
      {isEmployer && (
        <section>
          <h3>Company interviews</h3>
          {d.asEmployer.length === 0 && <p className="muted">No interviews scheduled. Schedule one from a shortlisted application.</p>}
          <div className="list">
            {d.asEmployer.map((i) => (
              <div key={i.interview_id} className="card">
                <p style={{ marginTop: 0 }}>
                  <Link to={`/employer/applications/${i.application_id}`}><strong>{i.candidate_first_name} {i.candidate_last_name}</strong></Link>
                  <span className="muted"> · {i.job_title}</span>
                </p>
                <InterviewCard i={i} reload={load} />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
