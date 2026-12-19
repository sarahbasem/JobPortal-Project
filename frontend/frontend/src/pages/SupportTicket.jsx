import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { shortDate } from '../format.js';
import { dateTime } from '../components/HiringPanels.jsx';
import { TicketStatus, Priority, tidy } from '../components/SupportBadges.jsx';

const AGENT_STATUSES = ['IN_PROGRESS', 'WAITING_USER', 'RESOLVED', 'CLOSED'];

export default function SupportTicket() {
  const { id } = useParams();
  const [d, setD] = useState(null);
  const [text, setText] = useState('');
  const [internal, setInternal] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(() => api(`/support/tickets/${id}`).then(setD).catch((e) => setError(e.message)), [id]);
  useEffect(() => { load(); }, [load]);

  async function run(fn) {
    setError('');
    try { await fn(); await load(); return true; } catch (e) { setError(e.message); await load(); return false; }
  }
  const send = async (e) => {
    e.preventDefault();
    if (await run(() => api(`/support/tickets/${id}/messages`, { method: 'POST', body: { message_body: text, is_internal_note: internal } }))) { setText(''); setInternal(false); }
  };
  const patch = (body) => run(() => api(`/support/tickets/${id}`, { method: 'PATCH', body }));

  if (!d) return error ? <div className="profile"><Link to="/support" className="muted">← Support</Link><p className="error">{error}</p></div> : <p className="muted">Loading…</p>;
  const { ticket: t, messages, payment, viewer } = d;
  const agent = viewer === 'agent';
  const closed = t.ticket_status === 'CLOSED';

  return (
    <div className="profile">
      <Link to="/support" className="muted">← Support</Link>
      <div className="page-head"><h2>#{t.ticket_id} · {t.subject}</h2><TicketStatus s={t.ticket_status} /></div>
      <p className="muted small">
        {tidy(t.category)} · <Priority p={t.priority} /> · opened {shortDate(t.created_at)} by {t.owner_name}
        {t.agent_name ? ` · handled by ${t.agent_name}` : ' · waiting for an agent'}
        {payment && <> · payment #{payment.payment_id} ({payment.currency_code} {Number(payment.amount).toLocaleString()}, {tidy(payment.payment_status)})</>}
      </p>
      {error && <p className="error">{error}</p>}

      <section className="card">
        <div className="chat">
          {messages.map((m) => (
            <div key={m.message_id} className={`bubble ${m.sender_is_agent ? 'agent' : 'customer'} ${m.is_internal_note ? 'internal' : ''}`}>
              <div className="bubble-head"><strong>{m.sender_name}</strong>{m.sender_is_agent ? ' · Support' : ''}{m.is_internal_note ? ' · internal note' : ''} <span className="muted small">{dateTime(m.sent_at)}</span></div>
              <div className="prewrap">{m.message_body}</div>
            </div>
          ))}
        </div>
      </section>

      {agent && !closed && (
        <section className="card profile-section">
          <h3>Agent actions</h3>
          <div className="inline" style={{ marginTop: 0, flexWrap: 'wrap' }}>
            {t.assigned_to_user_id === null && <button className="btn" onClick={() => patch({ assign_to_me: true })}>Take this ticket</button>}
            <select value="" onChange={(e) => e.target.value && patch({ ticket_status: e.target.value })} style={{ maxWidth: 220 }}>
              <option value="">Change status…</option>
              {AGENT_STATUSES.filter((s) => s !== t.ticket_status).map((s) => <option key={s} value={s}>{tidy(s)}</option>)}
            </select>
            <select value={t.priority} onChange={(e) => patch({ priority: e.target.value })} style={{ maxWidth: 200 }}>
              {['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map((p) => <option key={p} value={p}>Priority: {tidy(p)}</option>)}
            </select>
          </div>
        </section>
      )}

      {agent && payment && payment.payment_status === 'SUCCEEDED' && (
        <section className="card profile-section">
          <h3>Linked payment</h3>
          <p className="small">Payment #{payment.payment_id}: {payment.currency_code} {Number(payment.amount).toLocaleString()} (succeeded). A refund is all-or-nothing and cancels the plan it paid for.</p>
          <button className="btn btn-outline" onClick={() => window.confirm('Refund this payment in full?') && run(() => api(`/billing/payments/${payment.payment_id}/refund`, { method: 'POST' }))}>Refund payment</button>
        </section>
      )}

      {closed ? <p className="muted">This ticket is closed. Open a new ticket if you need more help.</p> : (
        <form className="card profile-section" onSubmit={send}>
          <h3>{t.ticket_status === 'RESOLVED' && !agent ? 'Not solved? Reply to reopen' : 'Reply'}</h3>
          <textarea rows="4" value={text} onChange={(e) => setText(e.target.value)} required />
          {agent && <label className="check"><input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} /> Internal note (the customer will not see it)</label>}
          <div className="inline">
            <button className="btn">{internal ? 'Add note' : 'Send reply'}</button>
            {!agent && <button type="button" className="btn btn-outline" onClick={() => patch({ ticket_status: 'CLOSED' })}>Close ticket</button>}
          </div>
        </form>
      )}
    </div>
  );
}
