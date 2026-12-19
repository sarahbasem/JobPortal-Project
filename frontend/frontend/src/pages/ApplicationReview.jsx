import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import StatusBadge from '../components/StatusBadge.jsx';
import { InterviewsPanel, OffersPanel, dateTime } from '../components/HiringPanels.jsx';

// Moves an employer may make (Appendix D). The database re-checks every one of them.
const NEXT = {
  Submitted: ['Under Review'],
  'Under Review': ['Shortlisted', 'Rejected'],
  Shortlisted: ['Interview', 'Rejected'],
  Interview: ['Offered', 'Rejected'],
  Offered: ['Hired', 'Rejected'],
};

export default function ApplicationReview() {
  const { id } = useParams();
  const [d, setD] = useState(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api(`/applications/${id}`).then((x) => { setD(x); setError(''); }).catch((e) => setError(e.message));
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function move(status) {
    setBusy(true);
    setError('');
    try {
      await api(`/applications/${id}/status`, { method: 'PATCH', body: { status, note: note.trim() || null } });
      setNote('');
      load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  if (!d) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;
  const { application: a, candidate: c } = d;
  // Interview and Offered are reached by scheduling an interview / issuing an offer (panels on the left).
  const actions = (NEXT[a.status] || []).filter((x) => x !== 'Interview' && x !== 'Offered');
  const hint = a.status === 'Shortlisted' ? 'Schedule an interview to move this candidate forward.' : a.status === 'Interview' ? 'Issue an offer to move this candidate forward.' : '';

  return (
    <div className="detail">
      <div className="detail-main">
        <Link to={`/employer/jobs/${a.job_id}/applications`} className="muted">← Applicants</Link>
        <h1>{c?.first_name} {c?.last_name}</h1>
        <p className="company big">Applied for {a.job_title}</p>
        <p className="muted">{c?.current_job_title || 'No title'} · {c?.years_of_experience ?? 0} yrs · {c?.email}</p>
        {c?.professional_summary && <p className="prewrap">{c.professional_summary}</p>}

        {d.resume && <p>Résumé: <a href={d.resume.file_url} target="_blank" rel="noreferrer">{d.resume.file_name}</a></p>}
        {a.cover_letter && (<><h3>Cover letter</h3><p className="prewrap">{a.cover_letter}</p></>)}

        {d.answers.length > 0 && (
          <>
            <h3>Screening answers</h3>
            {d.answers.map((x, i) => (
              <div key={i} className="qa"><p className="muted small">{x.question_text}</p><p>{x.answer_text}</p></div>
            ))}
          </>
        )}

        <h3>Timeline</h3>
        <ul className="timeline">
          {d.history.map((h, i) => (
            <li key={i}>
              <StatusBadge status={h.status} /> <span className="muted small">{dateTime(h.changed_at)} · {h.first_name} {h.last_name}</span>
              {h.change_note && <div className="small">{h.change_note}</div>}
            </li>
          ))}
        </ul>

        {d.documents.length > 0 && (
          <>
            <h3>Supporting documents</h3>
            <ul className="panel-list">{d.documents.map((x) => <li key={x.application_document_id}><a href={x.file_url} target="_blank" rel="noreferrer">{x.file_name}</a> <span className="muted small">· {x.document_type.replace('_', ' ').toLowerCase()}</span></li>)}</ul>
          </>
        )}
        <InterviewsPanel d={d} reload={load} />
        <OffersPanel d={d} reload={load} />
      </div>

      <aside className="detail-side">
        <div className="card">
          <p className="muted small">Current status</p>
          <p><StatusBadge status={a.status} /></p>
          {hint && <p className="muted small">{hint}</p>}
          {actions.length === 0 ? (
            <p className="muted small">{['Hired', 'Rejected', 'Withdrawn'].includes(a.status) ? 'This application is closed.' : hint ? '' : 'No further actions.'}</p>
          ) : (
            <>
              <label>Note (optional)
                <textarea rows="3" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Visible in the timeline" />
              </label>
              {actions.map((s) => (
                <button key={s} className={`btn btn-block ${s === 'Rejected' ? 'btn-danger' : ''}`} disabled={busy} onClick={() => move(s)} style={{ marginBottom: 8 }}>
                  {s === 'Under Review' ? 'Start review' : s === 'Rejected' ? 'Reject' : `Move to ${s}`}
                </button>
              ))}
            </>
          )}
          {error && <p className="error">{error}</p>}
        </div>
      </aside>
    </div>
  );
}
