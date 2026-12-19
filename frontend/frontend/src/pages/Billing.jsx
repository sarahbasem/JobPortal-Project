import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { shortDate, cap } from '../format.js';
import { dateTime } from '../components/HiringPanels.jsx';

const AUDIENCE = { JOB_SEEKER: 'Job seeker plans', EMPLOYER: 'Employer plans' };
const METHODS = [['CARD', 'Card'], ['BANK_TRANSFER', 'Bank transfer'], ['WALLET', 'Wallet'], ['OTHER', 'Other']];
const CYCLE = { MONTHLY: 'month', QUARTERLY: 'quarter', YEARLY: 'year' };
const PAY_CLASS = { SUCCEEDED: 'status-hired', FAILED: 'status-rejected', REFUNDED: 'status-withdrawn', PENDING: 'status-submitted' };
const SUB_CLASS = { ACTIVE: 'status-hired', PAST_DUE: 'status-rejected', PENDING: 'status-submitted', CANCELLED: 'status-withdrawn', EXPIRED: 'status-withdrawn' };
const tidy = (s) => cap(String(s).replace(/_/g, ' '));
const money = (amount, cur) => `${cur} ${Number(amount).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const price = (p) => (Number(p.price) > 0 ? `${money(p.price, p.currency_code)} / ${CYCLE[p.billing_cycle]}` : 'Free');

/** Confirm box shared by "choose plan" and "renew": payment method + demo failure switch. */
function PayBox({ title, amountText, replaces, free, showAuto, onConfirm, onCancel, busy }) {
  const [method, setMethod] = useState('CARD');
  const [auto, setAuto] = useState(false);
  const [fail, setFail] = useState(false);
  return (
    <div className="subform">
      <strong>{title}</strong>
      {replaces && <p className="muted small">This replaces your current plan, which will be cancelled.</p>}
      {!free && (
        <>
          <p className="small">You will be charged <strong>{amountText}</strong>.</p>
          <label>Payment method
            <select value={method} onChange={(e) => setMethod(e.target.value)}>{METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </label>
          <p className="muted small">Demo payment: nothing is charged and no card details are collected.</p>
          <label className="check"><input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} /> Simulate a failed payment (demo)</label>
        </>
      )}
      {showAuto && <label className="check"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Renew automatically</label>}
      <div className="inline">
        <button className="btn" disabled={busy} onClick={() => onConfirm({ payment_method: free ? undefined : method, auto_renew: auto, simulate_failure: fail })}>{free ? 'Confirm' : 'Pay now'}</button>
        <button className="btn btn-outline" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

function CurrentPlan({ sub, usage, run, busy }) {
  const [renewing, setRenewing] = useState(false);
  if (!sub) return <p className="muted">You have no plan for this account type. {` `}Choose one below.</p>;
  const limit = sub.max_active_jobs;
  const pct = limit ? Math.min(100, Math.round((usage / limit) * 100)) : 0;
  return (
    <>
      <div className="entry" style={{ borderBottom: 0 }}>
        <div>
          <strong>{sub.plan_name}</strong> <span className={`badge ${SUB_CLASS[sub.status]}`}>{tidy(sub.status)}</span>
          <div className="muted small">{price(sub)} · valid until {shortDate(sub.end_date)} · auto-renew {sub.auto_renew ? 'on' : 'off'}</div>
          {sub.status === 'PAST_DUE' && <div className="small" style={{ color: 'var(--danger)' }}>Your payment is overdue. Renew to keep your plan.</div>}
        </div>
        <div className="inline" style={{ marginTop: 0 }}>
          {Number(sub.price) > 0 && <button className="btn" onClick={() => setRenewing(true)}>Renew</button>}
          <button className="btn btn-outline" onClick={() => run(() => api(`/billing/subscriptions/${sub.subscription_id}`, { method: 'PATCH', body: { auto_renew: !sub.auto_renew } }), 'Saved')}>
            Turn auto-renew {sub.auto_renew ? 'off' : 'on'}
          </button>
          <button className="btn btn-outline" onClick={() => window.confirm('Cancel this plan? It ends immediately.') && run(() => api(`/billing/subscriptions/${sub.subscription_id}/cancel`, { method: 'POST' }), 'Plan cancelled')}>Cancel plan</button>
        </div>
      </div>
      {sub.target_audience === 'EMPLOYER' && (
        <div>
          <p className="small" style={{ margin: '4px 0' }}>Active jobs you posted: <strong>{usage}</strong>{limit ? ` of ${limit}` : ' (no limit)'}</p>
          {limit && <div className="meter"><div className="meter-fill" style={{ width: `${pct}%` }} /></div>}
        </div>
      )}
      {renewing && (
        <PayBox title="Renew for the next period" amountText={money(sub.price, sub.currency_code)} busy={busy} onCancel={() => setRenewing(false)}
          onConfirm={(o) => run(() => api(`/billing/subscriptions/${sub.subscription_id}/renew`, { method: 'POST', body: { payment_method: o.payment_method, simulate_failure: o.simulate_failure } }), 'Plan renewed').then((ok) => ok && setRenewing(false))} />
      )}
    </>
  );
}

export default function Billing() {
  const [me, setMe] = useState(null);
  const [plans, setPlans] = useState([]);
  const [choosing, setChoosing] = useState(null); // plan being purchased
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => { setMe(await api('/billing/me')); setPlans(await api('/billing/plans')); }, []);
  useEffect(() => { load().catch((e) => setError(e.message)); }, [load]);

  async function run(fn, ok) {
    setError(''); setMsg(''); setBusy(true);
    try { await fn(); await load(); setMsg(ok); setTimeout(() => setMsg(''), 3000); return true; }
    catch (e) { setError(e.message); await load().catch(() => {}); return false; }
    finally { setBusy(false); }
  }

  if (!me) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;
  if (me.eligible.length === 0) return <div className="profile"><h2>Plans &amp; billing</h2><p className="muted">Plans are available to job seekers and employers.</p></div>;

  return (
    <div className="profile">
      <h2>Plans &amp; billing</h2>
      {msg && <p className="ok-msg">{msg}</p>}
      {error && <p className="error">{error}</p>}

      {me.eligible.map((aud) => {
        const cur = me.current[aud];
        return (
          <section key={aud} className="card profile-section">
            <h3>{AUDIENCE[aud]}</h3>
            <CurrentPlan sub={cur} usage={me.usage.published_jobs} run={run} busy={busy} />
            <div className="plan-grid">
              {plans.filter((p) => p.target_audience === aud).map((p) => {
                const isCurrent = cur && cur.plan_id === p.plan_id && cur.status === 'ACTIVE';
                return (
                  <div key={p.plan_id} className={`plan ${isCurrent ? 'plan-current' : ''}`}>
                    <strong>{p.plan_name}</strong>
                    <div className="plan-price">{price(p)}</div>
                    {aud === 'EMPLOYER' && <div className="muted small">{p.max_active_jobs ? `Up to ${p.max_active_jobs} active jobs` : 'Unlimited active jobs'}</div>}
                    {p.description && <div className="muted small">{p.description}</div>}
                    {isCurrent ? <span className="tag tag-req">Your plan</span>
                      : <button className="btn btn-outline" onClick={() => setChoosing(p)}>{cur ? 'Switch to this plan' : 'Choose'}</button>}
                    {choosing?.plan_id === p.plan_id && (
                      <PayBox title={`Start "${p.plan_name}"`} amountText={money(p.price, p.currency_code)} free={!(Number(p.price) > 0)} showAuto replaces={!!cur && cur.status === 'ACTIVE'} busy={busy}
                        onCancel={() => setChoosing(null)}
                        onConfirm={(o) => run(() => api('/billing/subscribe', { method: 'POST', body: { plan_id: p.plan_id, ...o } }), `You are now on ${p.plan_name}`).then((ok) => ok && setChoosing(null))} />
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      <section className="card profile-section">
        <h3>Payment history</h3>
        {me.payments.length === 0 && <p className="muted">No payments yet.</p>}
        {me.payments.map((p) => (
          <div key={p.payment_id} className="entry">
            <div>
              <strong>{money(p.amount, p.currency_code)}</strong> · {p.plan_name || 'Payment'} <span className={`badge ${PAY_CLASS[p.payment_status]}`}>{tidy(p.payment_status)}</span>
              <div className="muted small">
                #{p.payment_id} · {tidy(p.payment_method)} · {dateTime(p.paid_at || p.created_at)}
                {p.billing_period_start && ` · covers ${shortDate(p.billing_period_start)} to ${shortDate(p.billing_period_end)}`}
              </div>
              <div className="muted small">Ref {p.provider_reference}</div>
            </div>
          </div>
        ))}
        <p className="muted small">Questions about a charge? Open a billing ticket from <Link to="/support">Support</Link> and attach the payment.</p>
      </section>
    </div>
  );
}
