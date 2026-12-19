import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { shortDate } from '../format.js';
import { TicketStatus, Priority, tidy } from '../components/SupportBadges.jsx';

const CATEGORIES = ['ACCOUNT', 'BILLING', 'TECHNICAL', 'OTHER'];

function NewTicket({ onCreated, onCancel }) {
  const [f, setF] = useState({ category: 'TECHNICAL', subject: '', message: '', priority: 'MEDIUM', payment_id: '' });
  const [payments, setPayments] = useState([]);
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  useEffect(() => { api('/support/my-payments').then(setPayments).catch(() => {}); }, []);

  async function submit(e) {
    e.preventDefault(); setError('');
    try {
      const r = await api('/support/tickets', { method: 'POST', body: {
        category: f.category, subject: f.subject, message: f.message, priority: f.priority,
        payment_id: f.category === 'BILLING' && f.payment_id ? Number(f.payment_id) : undefined } });
      onCreated(r.ticket_id);
    } catch (err) { setError(err.message); }
  }
  return (
    <form className="card profile-section" onSubmit={submit}>
      <h3>New support ticket</h3>
      <div className="row">
        <label className="grow">Category
          <select value={f.category} onChange={set('category')}>{CATEGORIES.map((c) => <option key={c} value={c}>{tidy(c)}</option>)}</select></label>
        <label className="grow">Priority
          <select value={f.priority} onChange={set('priority')}><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option></select></label>
      </div>
      {f.category === 'BILLING' && (
        <label>Related payment (optional)
          <select value={f.payment_id} onChange={set('payment_id')}>
            <option value="">None</option>
            {payments.map((p) => <option key={p.payment_id} value={p.payment_id}>#{p.payment_id} · {p.currency_code} {Number(p.amount).toLocaleString()} · {tidy(p.payment_status)} · {shortDate(p.created_at)}</option>)}
          </select>
        </label>
      )}
      <label>Subject<input value={f.subject} onChange={set('subject')} maxLength={200} required /></label>
      <label>How can we help?<textarea rows="5" value={f.message} onChange={set('message')} required /></label>
      {error && <p className="error">{error}</p>}
      <div className="inline"><button className="btn">Send ticket</button><button type="button" className="btn btn-outline" onClick={onCancel}>Cancel</button></div>
    </form>
  );
}

function TicketRow({ t, showOwner }) {
  return (
    <div className="card row-card">
      <div>
        <h3 style={{ margin: 0 }}><Link to={`/support/${t.ticket_id}`}>#{t.ticket_id} · {t.subject}</Link></h3>
        <p className="muted small">
          {showOwner && <>{t.owner_name} · </>}{tidy(t.category)} · opened {shortDate(t.created_at)} · {t.message_count} message{t.message_count === 1 ? '' : 's'}
          {t.agent_name ? ` · handled by ${t.agent_name}` : ' · unassigned'}
        </p>
      </div>
      <div className="inline" style={{ marginTop: 0 }}><Priority p={t.priority} /><TicketStatus s={t.ticket_status} /></div>
    </div>
  );
}

export default function Support() {
  const { isAgent } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState('mine');
  const [mine, setMine] = useState(null);
  const [queue, setQueue] = useState(null);
  const [filter, setFilter] = useState('open');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const loadMine = useCallback(() => api('/support/tickets').then(setMine).catch((e) => setError(e.message)), []);
  const loadQueue = useCallback(() => {
    const q = { open: '', unassigned: '&unassigned=1', mine: '&mine=1' }[filter];
    return api(`/support/tickets?scope=queue${q}`).then(setQueue).catch((e) => setError(e.message));
  }, [filter]);
  useEffect(() => { loadMine(); }, [loadMine]);
  useEffect(() => { if (isAgent && tab === 'queue') loadQueue(); }, [isAgent, tab, loadQueue]);

  const shown = tab === 'queue' ? queue : mine;
  return (
    <div className="profile">
      <div className="page-head">
        <h2>Support</h2>
        {!creating && <button className="btn" onClick={() => setCreating(true)}>+ New ticket</button>}
      </div>
      {error && <p className="error">{error}</p>}
      {creating && <NewTicket onCancel={() => setCreating(false)} onCreated={(id) => navigate(`/support/${id}`)} />}

      {isAgent && (
        <div className="inline" style={{ marginTop: 0 }}>
          <button className={`btn ${tab === 'mine' ? '' : 'btn-outline'}`} onClick={() => setTab('mine')}>My tickets</button>
          <button className={`btn ${tab === 'queue' ? '' : 'btn-outline'}`} onClick={() => setTab('queue')}>Support queue</button>
          {tab === 'queue' && (
            <select value={filter} onChange={(e) => setFilter(e.target.value)} style={{ maxWidth: 220, marginLeft: 'auto' }}>
              <option value="open">All tickets</option><option value="unassigned">Unassigned</option><option value="mine">Assigned to me</option>
            </select>
          )}
        </div>
      )}

      {!shown && !error && <p className="muted">Loading…</p>}
      {shown?.length === 0 && <p className="muted">{tab === 'queue' ? 'No tickets match this filter.' : 'You have no tickets yet. Use "New ticket" if you need help.'}</p>}
      <div className="list">{shown?.map((t) => <TicketRow key={t.ticket_id} t={t} showOwner={tab === 'queue'} />)}</div>
    </div>
  );
}
