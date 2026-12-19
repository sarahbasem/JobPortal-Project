import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import StatusBadge from '../components/StatusBadge.jsx';
import { InterviewStatus, dateTime } from '../components/HiringPanels.jsx';
import { shortDate, cap } from '../format.js';

const tidy = (s) => cap(s.replace(/_/g, ' '));
const mode = (m) => ({ IN_PERSON: 'In person', VIDEO: 'Video call', PHONE: 'Phone' }[m] || m);

/** Seeker view of one application: timeline, interviews and offers (accept / decline). */
const DOC_TYPES = ['PORTFOLIO', 'CERTIFICATE', 'COVER_LETTER', 'ID_DOCUMENT', 'OTHER'];

/** Supporting documents of one application (links; the main CV is chosen when applying). */
function Documents({ d, reload, applicationId }) {
  const empty = { document_type: 'PORTFOLIO', file_name: '', file_url: '' };
  const [f, setF] = useState(empty);
  const [error, setError] = useState('');
  const closed = ['Hired', 'Rejected', 'Withdrawn'].includes(d.application.status);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function add(e) {
    e.preventDefault(); setError('');
    try { await api(`/applications/${applicationId}/documents`, { method: 'POST', body: f }); setF(empty); reload(); } catch (err) { setError(err.message); }
  }
  async function remove(id) {
    setError('');
    try { await api(`/applications/${applicationId}/documents/${id}`, { method: 'DELETE' }); reload(); } catch (err) { setError(err.message); }
  }
  return (
    <section className="card">
      <h3>Supporting documents</h3>
      {d.documents.length === 0 && <p className="muted small">No documents added.</p>}
      {d.documents.map((x) => (
        <div key={x.application_document_id} className="entry">
          <div><a href={x.file_url} target="_blank" rel="noreferrer">{x.file_name}</a> <span className="tag">{tidy(x.document_type)}</span><div className="muted small">Added {shortDate(x.uploaded_at)}</div></div>
          {!closed && <button className="btn btn-outline" onClick={() => remove(x.application_document_id)}>Remove</button>}
        </div>
      ))}
      {!closed && (
        <form className="subform" onSubmit={add}>
          <div className="row">
            <label>Type<select value={f.document_type} onChange={set('document_type')}>{DOC_TYPES.map((t) => <option key={t} value={t}>{tidy(t)}</option>)}</select></label>
            <label className="grow">Name<input value={f.file_name} onChange={set('file_name')} placeholder="portfolio.pdf" required /></label>
          </div>
          <label>Link to the file<input value={f.file_url} onChange={set('file_url')} placeholder="https://…" required /></label>
          {error && <p className="error">{error}</p>}
          <button className="btn">Add document</button>
        </form>
      )}
    </section>
  );
}

export default function ApplicationDetail() {
  const { id } = useParams();
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => { api(`/applications/${id}`).then(setD).catch((e) => setError(e.message)); }, [id]);
  useEffect(() => { load(); }, [load]);

  async function respond(offer, status) {
    const word = status === 'ACCEPTED' ? 'accept' : 'decline';
    if (!window.confirm(`Do you want to ${word} this offer? This cannot be undone.`)) return;
    setError('');
    try { await api(`/offers/${offer.offer_id}`, { method: 'PATCH', body: { status } }); load(); } catch (e) { setError(e.message); load(); }
  }

  if (!d) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;
  const a = d.application;
  return (
    <div className="profile">
      <Link to="/applications" className="muted">← My applications</Link>
      <div className="page-head"><h2>{a.job_title}</h2><StatusBadge status={a.status} /></div>
      {error && <p className="error">{error}</p>}

      {d.offers.length > 0 && (
        <section className="card">
          <h3>Offers</h3>
          {d.offers.map((o) => (
            <div key={o.offer_id} className="entry">
              <div>
                <strong>{o.offered_salary ? `${o.currency_code} ${Number(o.offered_salary).toLocaleString()}` : 'Unpaid position'}</strong> · {tidy(o.employment_type)}
                <div className="muted small">Issued {shortDate(o.offer_date)}{o.expiry_date ? ` · answer before ${shortDate(o.expiry_date)}` : ''}</div>
                {o.terms_summary && <div className="small prewrap">{o.terms_summary}</div>}
              </div>
              {o.offer_status === 'PENDING' ? (
                <div className="inline" style={{ marginTop: 0 }}>
                  <button className="btn" onClick={() => respond(o, 'ACCEPTED')}>Accept</button>
                  <button className="btn btn-outline" onClick={() => respond(o, 'DECLINED')}>Decline</button>
                </div>
              ) : <span className={`badge ${o.offer_status === 'ACCEPTED' ? 'status-hired' : 'status-withdrawn'}`}>{tidy(o.offer_status)}</span>}
            </div>
          ))}
        </section>
      )}

      <section className="card">
        <h3>Interviews</h3>
        {d.interviews.length === 0 && <p className="muted small">No interviews scheduled yet.</p>}
        {d.interviews.map((i) => (
          <div key={i.interview_id} className="entry">
            <div>
              <strong>{i.type_name}</strong> · {dateTime(i.scheduled_start)} · {mode(i.interview_mode)}
              {i.location_text && <div className="muted small">Location: {i.location_text}</div>}
              {i.meeting_url && <div className="small"><a href={i.meeting_url} target="_blank" rel="noreferrer">Join link</a></div>}
            </div>
            <InterviewStatus s={i.interview_status} />
          </div>
        ))}
      </section>

      <Documents d={d} reload={load} applicationId={id} />

      <section className="card">
        <h3>Timeline</h3>
        <ul className="timeline">
          {d.history.map((h, i) => (
            <li key={i}><StatusBadge status={h.status} /> <span className="muted small">{dateTime(h.changed_at)}</span>{h.change_note && <div className="small">{h.change_note}</div>}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
