import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { shortDate, cap } from '../format.js';

export const dateTime = (d) => (d ? new Date(d).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '');
const mode = (m) => ({ IN_PERSON: 'In person', VIDEO: 'Video call', PHONE: 'Phone' }[m] || m);
const REC = { STRONG_HIRE: 'Strong hire', HIRE: 'Hire', NO_HIRE: 'No hire', STRONG_NO_HIRE: 'Strong no hire' };
const EMP_TYPES = ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP', 'VOLUNTEER', 'FREELANCE'];
const tidy = (s) => cap(s.replace(/_/g, ' '));

export function InterviewStatus({ s }) {
  const cls = { SCHEDULED: 'status-interview', COMPLETED: 'status-offered', CANCELLED: 'status-withdrawn', NO_SHOW: 'status-rejected' }[s] || '';
  return <span className={`badge ${cls}`}>{tidy(s)}</span>;
}

/** Feedback form for a panelist (only shown for COMPLETED interviews). */
export function FeedbackForm({ interviewId, onDone }) {
  const [f, setF] = useState({ technical_score: '', communication_score: '', overall_score: '3', recommendation: 'HIRE', comments: '' });
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const scores = [1, 2, 3, 4, 5];
  const sel = (k, optional) => (
    <select value={f[k]} onChange={set(k)}>{optional && <option value="">—</option>}{scores.map((n) => <option key={n} value={n}>{n}</option>)}</select>
  );
  async function submit(e) {
    e.preventDefault(); setError('');
    try {
      await api(`/interviews/${interviewId}/feedback`, { method: 'POST', body: {
        technical_score: f.technical_score ? Number(f.technical_score) : null,
        communication_score: f.communication_score ? Number(f.communication_score) : null,
        overall_score: Number(f.overall_score), recommendation: f.recommendation, comments: f.comments || null } });
      onDone();
    } catch (err) { setError(err.message); }
  }
  return (
    <form className="subform" onSubmit={submit}>
      <strong>Your feedback</strong>
      <div className="row">
        <label>Technical (1-5){sel('technical_score', true)}</label>
        <label>Communication (1-5){sel('communication_score', true)}</label>
        <label>Overall (1-5){sel('overall_score')}</label>
        <label>Recommendation
          <select value={f.recommendation} onChange={set('recommendation')}>{Object.entries(REC).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
      </div>
      <label>Comments<textarea rows="2" value={f.comments} onChange={set('comments')} /></label>
      {error && <p className="error">{error}</p>}
      <button className="btn">Submit feedback</button>
    </form>
  );
}

/** One interview with its panel, feedback and the actions available to company people. */
export function InterviewCard({ i, reload, canManage = true }) {
  const [error, setError] = useState('');
  async function setStatus(status) {
    setError('');
    try { await api(`/interviews/${i.interview_id}/status`, { method: 'PATCH', body: { status } }); reload(); } catch (e) { setError(e.message); }
  }
  async function respond(status) {
    setError('');
    try { await api(`/interviews/${i.interview_id}/response`, { method: 'PATCH', body: { status } }); reload(); } catch (e) { setError(e.message); }
  }
  const mine = i.mine;
  return (
    <div className="entry-block">
      <div className="entry" style={{ borderBottom: 0 }}>
        <div>
          <strong>{i.type_name}</strong> · {dateTime(i.scheduled_start)} – {new Date(i.scheduled_end).toLocaleTimeString('en-GB', { timeStyle: 'short' })} · {mode(i.interview_mode)}
          {i.location_text && <div className="muted small">Location: {i.location_text}</div>}
          {i.meeting_url && <div className="small"><a href={i.meeting_url} target="_blank" rel="noreferrer">Join link</a></div>}
        </div>
        <InterviewStatus s={i.interview_status} />
      </div>
      {i.panelists && (
        <ul className="panel-list">
          {i.panelists.map((p) => (
            <li key={p.interview_panelist_id}>
              {p.first_name} {p.last_name} <span className="muted small">· {tidy(p.panelist_role)} · {tidy(p.invitation_status)}</span>
              {p.feedback_id && (
                <div className="small feedback">
                  Overall {p.overall_score}/5{p.technical_score ? `, technical ${p.technical_score}/5` : ''}{p.communication_score ? `, communication ${p.communication_score}/5` : ''} · <strong>{REC[p.recommendation]}</strong>
                  {p.comments && <div className="muted">{p.comments}</div>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {canManage && i.interview_status === 'SCHEDULED' && (
        <div className="inline">
          {mine && mine.invitation_status === 'PENDING' && <>
            <button className="btn" onClick={() => respond('ACCEPTED')}>Accept invitation</button>
            <button className="btn btn-outline" onClick={() => respond('DECLINED')}>Decline</button>
          </>}
          <button className="btn btn-outline" onClick={() => setStatus('COMPLETED')}>Mark completed</button>
          <button className="btn btn-outline" onClick={() => setStatus('NO_SHOW')}>No-show</button>
          <button className="btn btn-outline" onClick={() => setStatus('CANCELLED')}>Cancel</button>
        </div>
      )}
      {canManage && i.interview_status === 'COMPLETED' && mine && !mine.feedback_id && <FeedbackForm interviewId={i.interview_id} onDone={reload} />}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

/** Employer: interviews of an application + schedule form. */
export function InterviewsPanel({ d, reload }) {
  const a = d.application;
  const [lookups, setLookups] = useState(null);
  const [colleagues, setColleagues] = useState([]);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ interview_type_id: '', date: '', start: '10:00', end: '11:00', interview_mode: 'VIDEO', location_text: '', meeting_url: '', panelists: [] });
  const [error, setError] = useState('');
  const canSchedule = ['Shortlisted', 'Interview'].includes(a.status);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    if (!open) return;
    api('/lookups').then(setLookups).catch((e) => setError(e.message));
    api(`/applications/${a.application_id}/colleagues`).then(setColleagues).catch(() => {});
  }, [open, a.application_id]);

  async function submit(e) {
    e.preventDefault(); setError('');
    try {
      await api(`/applications/${a.application_id}/interviews`, { method: 'POST', body: {
        interview_type_id: Number(f.interview_type_id), scheduled_start: `${f.date}T${f.start}`, scheduled_end: `${f.date}T${f.end}`,
        interview_mode: f.interview_mode, location_text: f.location_text || null, meeting_url: f.meeting_url || null,
        panelist_user_ids: f.panelists.map(Number) } });
      setOpen(false); reload();
    } catch (err) { setError(err.message); }
  }
  const togglePanelist = (id) => setF({ ...f, panelists: f.panelists.includes(id) ? f.panelists.filter((x) => x !== id) : [...f.panelists, id] });

  return (
    <>
      <h3>Interviews</h3>
      {d.interviews.length === 0 && <p className="muted small">No interviews yet.</p>}
      {d.interviews.map((i) => <InterviewCard key={i.interview_id} i={i} reload={reload} />)}
      {canSchedule && !open && <button className="btn btn-outline" onClick={() => setOpen(true)}>+ Schedule interview</button>}
      {open && (
        <form className="subform" onSubmit={submit}>
          <div className="row">
            <label>Type<select value={f.interview_type_id} onChange={set('interview_type_id')} required>
              <option value="">Choose…</option>{lookups?.interviewTypes.map((t) => <option key={t.interview_type_id} value={t.interview_type_id}>{t.type_name}</option>)}</select></label>
            <label>Mode<select value={f.interview_mode} onChange={set('interview_mode')}>
              <option value="VIDEO">Video call</option><option value="IN_PERSON">In person</option><option value="PHONE">Phone</option></select></label>
          </div>
          <div className="row">
            <label>Date<input type="date" value={f.date} onChange={set('date')} required /></label>
            <label>From<input type="time" value={f.start} onChange={set('start')} required /></label>
            <label>To<input type="time" value={f.end} onChange={set('end')} required /></label>
          </div>
          {f.interview_mode === 'VIDEO' && <label>Meeting link<input value={f.meeting_url} onChange={set('meeting_url')} placeholder="https://…" required /></label>}
          {f.interview_mode === 'IN_PERSON' && <label>Location<input value={f.location_text} onChange={set('location_text')} required /></label>}
          <p className="muted small" style={{ marginBottom: 4 }}>Add other panelists (you are added as lead):</p>
          <div className="checks">
            {colleagues.map((c) => (
              <label key={c.user_id} className="check" style={{ marginRight: 14 }}>
                <input type="checkbox" checked={f.panelists.includes(c.user_id)} onChange={() => togglePanelist(c.user_id)} /> {c.first_name} {c.last_name}
              </label>
            ))}
          </div>
          {error && <p className="error">{error}</p>}
          <div className="inline"><button className="btn">Schedule</button><button type="button" className="btn btn-outline" onClick={() => setOpen(false)}>Cancel</button></div>
        </form>
      )}
      {!open && error && <p className="error">{error}</p>}
    </>
  );
}

/** Employer: offers of an application + issue form. */
export function OffersPanel({ d, reload }) {
  const a = d.application;
  const [lookups, setLookups] = useState(null);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ employment_type: 'FULL_TIME', offered_salary: '', currency_id: '', expiry_date: '', terms_summary: '' });
  const [error, setError] = useState('');
  const hasPending = d.offers.some((o) => o.offer_status === 'PENDING');
  const canIssue = ['Interview', 'Offered'].includes(a.status) && !hasPending;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  useEffect(() => { if (open) api('/lookups').then(setLookups).catch((e) => setError(e.message)); }, [open]);

  async function submit(e) {
    e.preventDefault(); setError('');
    try {
      await api(`/applications/${a.application_id}/offers`, { method: 'POST', body: {
        employment_type: f.employment_type, offered_salary: f.offered_salary || null, currency_id: f.offered_salary ? Number(f.currency_id) : null,
        expiry_date: f.expiry_date || null, terms_summary: f.terms_summary || null } });
      setOpen(false); reload();
    } catch (err) { setError(err.message); }
  }
  async function withdraw(id) {
    setError('');
    try { await api(`/offers/${id}`, { method: 'PATCH', body: { status: 'WITHDRAWN' } }); reload(); } catch (e) { setError(e.message); }
  }
  return (
    <>
      <h3>Offers</h3>
      {d.offers.length === 0 && <p className="muted small">No offers yet.</p>}
      {d.offers.map((o) => (
        <div key={o.offer_id} className="entry">
          <div>
            <strong>{o.offered_salary ? `${o.currency_code} ${Number(o.offered_salary).toLocaleString()}` : 'No salary (unpaid)'}</strong> · {tidy(o.employment_type)}
            <div className="muted small">Issued {shortDate(o.offer_date)}{o.expiry_date ? ` · valid until ${shortDate(o.expiry_date)}` : ''}</div>
            {o.terms_summary && <div className="small prewrap">{o.terms_summary}</div>}
          </div>
          <div className="inline" style={{ marginTop: 0 }}>
            <span className={`badge ${o.offer_status === 'ACCEPTED' ? 'status-hired' : o.offer_status === 'PENDING' ? 'status-under-review' : 'status-withdrawn'}`}>{tidy(o.offer_status)}</span>
            {o.offer_status === 'PENDING' && <button className="btn btn-outline" onClick={() => withdraw(o.offer_id)}>Withdraw</button>}
          </div>
        </div>
      ))}
      {d.offers.some((o) => o.offer_status === 'ACCEPTED') && a.status === 'Offered' && <p className="ok-msg">The candidate accepted. Use "Move to Hired" to finish.</p>}
      {canIssue && !open && <button className="btn btn-outline" onClick={() => setOpen(true)}>+ Issue offer</button>}
      {open && (
        <form className="subform" onSubmit={submit}>
          <div className="row">
            <label>Employment type<select value={f.employment_type} onChange={set('employment_type')}>{EMP_TYPES.map((t) => <option key={t} value={t}>{tidy(t)}</option>)}</select></label>
            <label>Salary (empty for unpaid)<input type="number" min="1" value={f.offered_salary} onChange={set('offered_salary')} /></label>
            <label>Currency<select value={f.currency_id} onChange={set('currency_id')} required={!!f.offered_salary}>
              <option value="">—</option>{lookups?.currencies.map((c) => <option key={c.currency_id} value={c.currency_id}>{c.currency_code}</option>)}</select></label>
          </div>
          <label>Valid until (optional)<input type="date" value={f.expiry_date} onChange={set('expiry_date')} /></label>
          <label>Terms summary<textarea rows="3" value={f.terms_summary} onChange={set('terms_summary')} placeholder="Start date, benefits, notice period…" /></label>
          {error && <p className="error">{error}</p>}
          <div className="inline"><button className="btn">Send offer</button><button type="button" className="btn btn-outline" onClick={() => setOpen(false)}>Cancel</button></div>
        </form>
      )}
      {!open && error && <p className="error">{error}</p>}
    </>
  );
}
