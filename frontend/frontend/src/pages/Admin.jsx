import { Fragment, useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { shortDate, cap } from '../format.js';
import { dateTime } from '../components/HiringPanels.jsx';

const TABS = [['overview', 'Overview'], ['users', 'Users'], ['companies', 'Companies'], ['jobs', 'Jobs'], ['money', 'Payments'], ['roles', 'Roles'], ['recruiters', 'Recruiters'], ['reference', 'Reference data']];
const tidy = (s) => cap(String(s).replace(/_/g, ' '));
const money = (n, cur) => `${cur} ${Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const GOOD = new Set(['ACTIVE', 'VERIFIED', 'PUBLISHED', 'SUCCEEDED']);
const BAD = new Set(['SUSPENDED', 'DEACTIVATED', 'REJECTED', 'FAILED']);
const Status = ({ s }) => <span className={`badge ${GOOD.has(s) ? 'status-hired' : BAD.has(s) ? 'status-rejected' : 'status-withdrawn'}`}>{tidy(s)}</span>;

/** Small helper shared by the tabs: run an API call, show feedback, then reload. */
function useRunner(reload) {
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const run = useCallback(async (fn, ok = 'Saved') => {
    setError(''); setMsg('');
    try { await fn(); await reload(); setMsg(ok); setTimeout(() => setMsg(''), 2500); return true; } catch (e) { setError(e.message); return false; }
  }, [reload]);
  const banner = (<>{msg && <p className="ok-msg">{msg}</p>}{error && <p className="error">{error}</p>}</>);
  return { run, banner, setError };
}

export default function Admin() {
  const [tab, setTab] = useState('overview');
  return (
    <div>
      <h2>Administration</h2>
      <div className="admin-tabs" style={{ marginBottom: 16 }}>
        {TABS.map(([k, l]) => <button key={k} className={`btn ${tab === k ? '' : 'btn-outline'}`} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {tab === 'overview' && <Overview />}
      {tab === 'users' && <Users />}
      {tab === 'companies' && <Companies />}
      {tab === 'jobs' && <Jobs />}
      {tab === 'money' && <Money />}
      {tab === 'roles' && <Roles />}
      {tab === 'recruiters' && <Recruiters />}
      {tab === 'reference' && <Reference />}
    </div>
  );
}

// ------------------------------------------------------------------ overview
function Stat({ title, total, parts }) {
  const entries = Object.entries(parts || {});
  return (
    <div className="stat">
      <span className="muted small">{title}</span>
      <strong>{total ?? entries.reduce((a, [, n]) => a + n, 0)}</strong>
      <ul>{entries.map(([k, n]) => <li key={k}><span>{tidy(k)}</span><span>{n}</span></li>)}</ul>
    </div>
  );
}
function Overview() {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api('/admin/overview').then(setD).catch((e) => setError(e.message)); }, []);
  if (!d) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;
  return (
    <>
      <div className="stat-grid">
        <Stat title="Users" parts={d.users} />
        <Stat title="Companies" parts={d.companies} />
        <Stat title="Jobs" parts={d.jobs} />
        <Stat title="Applications" parts={d.applications} />
        <Stat title="Interviews" parts={d.interviews} />
        <Stat title="Offers" parts={d.offers} />
        <Stat title="Subscriptions" parts={d.subscriptions} />
        <Stat title="Support tickets" parts={d.tickets} />
        <Stat title="Role assignments" total={d.roles.reduce((a, r) => a + r.n, 0)} parts={Object.fromEntries(d.roles.map((r) => [r.role_name, r.n]))} />
      </div>
      <section className="card profile-section" style={{ marginTop: 16 }}>
        <h3>Revenue</h3>
        {d.revenue.length === 0 && <p className="muted small">No payments yet.</p>}
        <div className="table-wrap"><table className="table"><thead><tr><th>Currency</th><th>Collected</th><th>Refunded</th><th>Net</th></tr></thead>
          <tbody>{d.revenue.map((r) => <tr key={r.currency_code}><td>{r.currency_code}</td><td>{Number(r.collected).toLocaleString()}</td><td>{Number(r.refunded).toLocaleString()}</td><td><strong>{Number(r.collected).toLocaleString()}</strong></td></tr>)}</tbody></table></div>
        <p className="muted small">Collected counts succeeded payments; refunded payments are listed separately. Currencies are not converted.</p>
      </section>
      <section className="card profile-section" style={{ marginTop: 16 }}>
        <h3>Newest users</h3>
        {d.recentUsers.map((u) => <div key={u.user_id} className="entry"><div><strong>{u.first_name} {u.last_name}</strong> <span className="muted">· {u.email}</span></div><div><Status s={u.account_status} /> <span className="muted small">{shortDate(u.created_at)}</span></div></div>)}
      </section>
    </>
  );
}

// ------------------------------------------------------------------ users
function Users() {
  const [q, setQ] = useState(''); const [status, setStatus] = useState(''); const [role, setRole] = useState('');
  const [rows, setRows] = useState(null); const [roles, setRoles] = useState([]); const [open, setOpen] = useState(null);
  const load = useCallback(() => {
    const p = new URLSearchParams(); if (q) p.set('q', q); if (status) p.set('status', status); if (role) p.set('role', role);
    return api(`/admin/users?${p}`).then(setRows);
  }, [q, status, role]);
  const { run, banner } = useRunner(load);
  useEffect(() => { const t = setTimeout(() => { load().catch(() => {}); }, 250); return () => clearTimeout(t); }, [load]);
  useEffect(() => { api('/admin/roles').then((r) => setRoles(r.roles)).catch(() => {}); }, []);

  return (
    <section className="card profile-section">
      {banner}
      <div className="row">
        <input placeholder="Search name or e-mail" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ maxWidth: 190 }}><option value="">Any status</option>{['ACTIVE', 'SUSPENDED', 'DEACTIVATED', 'PENDING_VERIFICATION'].map((s) => <option key={s} value={s}>{tidy(s)}</option>)}</select>
        <select value={role} onChange={(e) => setRole(e.target.value)} style={{ maxWidth: 190 }}><option value="">Any role</option>{roles.map((r) => <option key={r.role_id}>{r.role_name}</option>)}</select>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>User</th><th>Roles</th><th>Status</th><th>Last login</th><th>Actions</th></tr></thead>
          <tbody>
            {rows?.map((u) => (
              <Fragment key={u.user_id}>
                <tr>
                  <td><strong>{u.first_name} {u.last_name}</strong><div className="muted small">{u.email}</div></td>
                  <td className="small">{u.roles || '—'}</td>
                  <td><Status s={u.account_status} /></td>
                  <td className="small">{u.last_login_at ? shortDate(u.last_login_at) : 'never'}</td>
                  <td>
                    <div className="inline" style={{ marginTop: 0 }}>
                      <select value="" onChange={(e) => e.target.value && run(() => api(`/admin/users/${u.user_id}/status`, { method: 'PATCH', body: { account_status: e.target.value } }), 'Status changed')} style={{ maxWidth: 150 }}>
                        <option value="">Set status…</option>{['ACTIVE', 'SUSPENDED', 'DEACTIVATED'].filter((s) => s !== u.account_status).map((s) => <option key={s} value={s}>{tidy(s)}</option>)}
                      </select>
                      <button className="btn btn-outline" onClick={() => setOpen(open === u.user_id ? null : u.user_id)}>Roles</button>
                    </div>
                  </td>
                </tr>
                {open === u.user_id && (
                  <tr><td colSpan="5">
                    <div className="tags">
                      {(u.roles ? u.roles.split(', ') : []).map((rn) => { const r = roles.find((x) => x.role_name === rn); return r && (
                        <span key={rn} className="tag">{rn}<button className="tag-btn" title="Remove role" onClick={() => run(() => api(`/admin/users/${u.user_id}/roles/${r.role_id}`, { method: 'DELETE' }), 'Role removed')}>✕</button></span>); })}
                      <select value="" onChange={(e) => e.target.value && run(() => api(`/admin/users/${u.user_id}/roles`, { method: 'POST', body: { role_id: Number(e.target.value) } }), 'Role added')} style={{ maxWidth: 180 }}>
                        <option value="">Add role…</option>{roles.filter((r) => !(u.roles || '').split(', ').includes(r.role_name)).map((r) => <option key={r.role_id} value={r.role_id}>{r.role_name}</option>)}
                      </select>
                    </div>
                  </td></tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {rows && rows.length === 0 && <p className="muted">No users match.</p>}
      {rows && rows.length === 200 && <p className="muted small">Showing the first 200 matches. Narrow the search to see more.</p>}
    </section>
  );
}

// ------------------------------------------------------------------ companies
function Companies() {
  const [status, setStatus] = useState(''); const [q, setQ] = useState(''); const [rows, setRows] = useState(null);
  const load = useCallback(() => { const p = new URLSearchParams(); if (status) p.set('status', status); if (q) p.set('q', q); return api(`/admin/companies?${p}`).then(setRows); }, [status, q]);
  const { run, banner } = useRunner(load);
  useEffect(() => { const t = setTimeout(() => { load().catch(() => {}); }, 250); return () => clearTimeout(t); }, [load]);
  return (
    <section className="card profile-section">
      {banner}
      <div className="row">
        <input placeholder="Search company" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ maxWidth: 190 }}><option value="">Any verification</option>{['PENDING', 'UNVERIFIED', 'VERIFIED', 'REJECTED'].map((s) => <option key={s} value={s}>{tidy(s)}</option>)}</select>
      </div>
      <div className="table-wrap"><table className="table">
        <thead><tr><th>Company</th><th>Industry</th><th>Members</th><th>Active jobs</th><th>Verification</th></tr></thead>
        <tbody>{rows?.map((c) => (
          <tr key={c.company_id}>
            <td><strong>{c.company_name}</strong><div className="muted small">{c.registration_number || 'no registration number'}</div></td>
            <td className="small">{c.industry_name}</td><td>{c.members}</td><td>{c.active_jobs}</td>
            <td><div className="inline" style={{ marginTop: 0 }}><Status s={c.verification_status} />
              <select value="" onChange={(e) => e.target.value && run(() => api(`/admin/companies/${c.company_id}/verification`, { method: 'PATCH', body: { verification_status: e.target.value } }), 'Verification updated')} style={{ maxWidth: 140 }}>
                <option value="">Change…</option>{['VERIFIED', 'REJECTED', 'PENDING', 'UNVERIFIED'].filter((s) => s !== c.verification_status).map((s) => <option key={s} value={s}>{tidy(s)}</option>)}
              </select></div></td>
          </tr>))}</tbody>
      </table></div>
    </section>
  );
}

// ------------------------------------------------------------------ jobs
const JOB_MOVES = { DRAFT: ['PUBLISHED', 'ARCHIVED'], PUBLISHED: ['CLOSED', 'ARCHIVED'], CLOSED: ['PUBLISHED', 'ARCHIVED'], ARCHIVED: [] };
function Jobs() {
  const [status, setStatus] = useState('PUBLISHED'); const [q, setQ] = useState(''); const [rows, setRows] = useState(null);
  const load = useCallback(() => { const p = new URLSearchParams(); if (status) p.set('status', status); if (q) p.set('q', q); return api(`/admin/jobs?${p}`).then(setRows); }, [status, q]);
  const { run, banner } = useRunner(load);
  useEffect(() => { const t = setTimeout(() => { load().catch(() => {}); }, 250); return () => clearTimeout(t); }, [load]);
  return (
    <section className="card profile-section">
      {banner}
      <div className="row">
        <input placeholder="Search job or company" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ maxWidth: 190 }}><option value="">Any status</option>{Object.keys(JOB_MOVES).map((s) => <option key={s} value={s}>{tidy(s)}</option>)}</select>
      </div>
      <div className="table-wrap"><table className="table">
        <thead><tr><th>Job</th><th>Type</th><th>Applications</th><th>Posted</th><th>Status</th></tr></thead>
        <tbody>{rows?.map((j) => (
          <tr key={j.job_id}>
            <td><strong>{j.job_title}</strong><div className="muted small">{j.company_name}</div></td><td className="small">{j.type_name}</td><td>{j.applications}</td><td className="small">{j.posted_at ? shortDate(j.posted_at) : '—'}</td>
            <td><div className="inline" style={{ marginTop: 0 }}><Status s={j.publication_status} />
              {JOB_MOVES[j.publication_status].map((m) => <button key={m} className="btn btn-outline" onClick={() => window.confirm(`Move "${j.job_title}" to ${tidy(m)}?`) && run(() => api(`/admin/jobs/${j.job_id}/status`, { method: 'PATCH', body: { publication_status: m } }), 'Job updated')}>{tidy(m)}</button>)}</div></td>
          </tr>))}</tbody>
      </table></div>
      {rows?.length === 0 && <p className="muted">No jobs match.</p>}
    </section>
  );
}

// ------------------------------------------------------------------ payments
function Money() {
  const [pay, setPay] = useState(null); const [subs, setSubs] = useState(null); const [status, setStatus] = useState('');
  const load = useCallback(async () => { setPay(await api(`/admin/payments${status ? `?status=${status}` : ''}`)); setSubs(await api('/admin/subscriptions')); }, [status]);
  const { run, banner } = useRunner(load);
  useEffect(() => { load().catch(() => {}); }, [load]);
  return (
    <>
      <section className="card profile-section">
        <div className="page-head"><h3>Payments</h3>
          <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ maxWidth: 190 }}><option value="">Any status</option>{['SUCCEEDED', 'PENDING', 'FAILED', 'REFUNDED'].map((s) => <option key={s} value={s}>{tidy(s)}</option>)}</select></div>
        {banner}
        <div className="table-wrap"><table className="table">
          <thead><tr><th>#</th><th>User</th><th>Plan</th><th>Amount</th><th>Method</th><th>Date</th><th>Status</th></tr></thead>
          <tbody>{pay?.map((p) => (
            <tr key={p.payment_id}>
              <td>{p.payment_id}</td><td className="small">{p.email}</td><td className="small">{p.plan_name || '—'}</td><td>{money(p.amount, p.currency_code)}</td><td className="small">{tidy(p.payment_method)}</td><td className="small">{dateTime(p.paid_at || p.created_at)}</td>
              <td><div className="inline" style={{ marginTop: 0 }}><Status s={p.payment_status} />
                {p.payment_status === 'SUCCEEDED' && <button className="btn btn-outline" onClick={() => window.confirm(`Refund payment #${p.payment_id} in full? This cancels the plan it paid for.`) && run(() => api(`/billing/payments/${p.payment_id}/refund`, { method: 'POST' }), 'Payment refunded')}>Refund</button>}</div></td>
            </tr>))}</tbody>
        </table></div>
      </section>
      <section className="card profile-section" style={{ marginTop: 16 }}>
        <h3>Subscriptions</h3>
        <div className="table-wrap"><table className="table">
          <thead><tr><th>User</th><th>Plan</th><th>Audience</th><th>Period</th><th>Auto-renew</th><th>Status</th></tr></thead>
          <tbody>{subs?.map((s) => (
            <tr key={s.subscription_id}><td className="small">{s.email}</td><td>{s.plan_name}<div className="muted small">{Number(s.price) > 0 ? money(s.price, s.currency_code) : 'Free'}</div></td><td className="small">{tidy(s.target_audience)}</td>
              <td className="small">{shortDate(s.start_date)} – {shortDate(s.end_date)}</td><td className="small">{s.auto_renew ? 'On' : 'Off'}</td><td><Status s={s.status} /></td></tr>))}</tbody>
        </table></div>
      </section>
    </>
  );
}

// ------------------------------------------------------------------ roles & permissions
function Roles() {
  const [d, setD] = useState(null);
  const load = useCallback(() => api('/admin/roles').then(setD), []);
  const { run, banner } = useRunner(load);
  useEffect(() => { load().catch(() => {}); }, [load]);
  if (!d) return <p className="muted">Loading…</p>;
  const toggle = (role, pid) => {
    const has = role.permission_ids.includes(pid);
    const ids = has ? role.permission_ids.filter((x) => x !== pid) : [...role.permission_ids, pid];
    run(() => api(`/admin/roles/${role.role_id}/permissions`, { method: 'PUT', body: { permission_ids: ids } }), 'Permissions saved');
  };
  return (
    <section className="card profile-section">
      <h3>Roles and permissions</h3>
      <p className="muted small">Tick a box to grant a permission to a role. Changes are saved at once. Add or rename permissions and roles in Reference data.</p>
      {banner}
      <div className="table-wrap"><table className="table">
        <thead><tr><th>Permission</th>{d.roles.map((r) => <th key={r.role_id} title={r.description}>{r.role_name}<div className="muted small">{r.user_count} users</div></th>)}</tr></thead>
        <tbody>{d.permissions.map((p) => (
          <tr key={p.permission_id}><td><strong className="small">{p.permission_code}</strong><div className="muted small">{p.permission_name}</div></td>
            {d.roles.map((r) => <td key={r.role_id}><input type="checkbox" checked={r.permission_ids.includes(p.permission_id)} onChange={() => toggle(r, p.permission_id)} style={{ width: 'auto', minHeight: 0 }} /></td>)}</tr>))}</tbody>
      </table></div>
    </section>
  );
}

// ------------------------------------------------------------------ recruiters
function Recruiters() {
  const [list, setList] = useState(null); const [companies, setCompanies] = useState([]); const [agencies, setAgencies] = useState([]);
  const load = useCallback(() => api('/admin/recruiters').then(setList), []);
  const { run, banner } = useRunner(load);
  useEffect(() => {
    load().catch(() => {});
    api('/admin/companies').then(setCompanies).catch(() => {});
    api('/admin/reference/agencies').then((r) => setAgencies(r.rows)).catch(() => {});
  }, [load]);
  const [link, setLink] = useState({ recruiter_id: '', company_id: '', agency_id: '', start_date: new Date().toISOString().slice(0, 10), end_date: '' });
  const [np, setNp] = useState({ email: '', recruiter_type: 'INTERNAL', professional_title: '' });
  const setL = (k) => (e) => setLink({ ...link, [k]: e.target.value });

  async function addProfile(e) {
    e.preventDefault();
    const found = await api(`/admin/users?q=${encodeURIComponent(np.email)}`);
    const user = found.find((u) => u.email.toLowerCase() === np.email.trim().toLowerCase());
    if (!user) return run(async () => { throw new Error('No user with this exact e-mail'); });
    if (await run(() => api('/admin/recruiters', { method: 'POST', body: { user_id: user.user_id, recruiter_type: np.recruiter_type, professional_title: np.professional_title || null } }), 'Recruiter profile created')) setNp({ email: '', recruiter_type: 'INTERNAL', professional_title: '' });
  }
  const addLink = async (e) => {
    e.preventDefault();
    await run(() => api('/admin/recruiter-clients', { method: 'POST', body: { recruiter_id: Number(link.recruiter_id), company_id: Number(link.company_id), agency_id: link.agency_id ? Number(link.agency_id) : null, start_date: link.start_date, end_date: link.end_date || null } }), 'Client linked');
  };
  const chosen = list?.find((r) => String(r.recruiter_id) === String(link.recruiter_id));
  return (
    <>
      {banner}
      <section className="card profile-section">
        <h3>Recruiters and their clients</h3>
        {list?.map((r) => (
          <div key={r.recruiter_id} className="entry-block">
            <strong>{r.first_name} {r.last_name}</strong> <span className="muted">· {r.email}</span> <span className="tag">{cap(r.recruiter_type)}</span>
            {r.clients.length === 0 && <div className="muted small">No clients.</div>}
            {r.clients.map((c) => (
              <div key={c.recruiter_client_id} className="entry" style={{ borderBottom: 0, padding: '4px 0' }}>
                <div className="small">{c.company_name}{c.agency_name ? ` via ${c.agency_name}` : ''} · {shortDate(c.start_date)} – {c.end_date ? shortDate(c.end_date) : 'open'}</div>
                <div className="inline" style={{ marginTop: 0 }}><Status s={c.relationship_status} />
                  {c.relationship_status === 'ACTIVE' && <button className="btn btn-outline" onClick={() => run(() => api(`/admin/recruiter-clients/${c.recruiter_client_id}`, { method: 'PATCH', body: { relationship_status: 'ENDED', end_date: new Date().toISOString().slice(0, 10) } }), 'Link ended')}>End link</button>}</div>
              </div>))}
          </div>))}
      </section>
      <section className="card profile-section" style={{ marginTop: 16 }}>
        <h3>Link a recruiter to a company</h3>
        <p className="muted small">Agency recruiters must be linked through an agency; internal and freelance recruiters must not.</p>
        <form onSubmit={addLink}>
          <div className="row">
            <label className="grow">Recruiter<select value={link.recruiter_id} onChange={setL('recruiter_id')} required><option value="">Choose…</option>{list?.map((r) => <option key={r.recruiter_id} value={r.recruiter_id}>{r.first_name} {r.last_name} ({cap(r.recruiter_type)})</option>)}</select></label>
            <label className="grow">Company<select value={link.company_id} onChange={setL('company_id')} required><option value="">Choose…</option>{companies.map((c) => <option key={c.company_id} value={c.company_id}>{c.company_name}</option>)}</select></label>
            <label className="grow">Agency{chosen && chosen.recruiter_type !== 'AGENCY' ? ' (not for this type)' : ''}<select value={link.agency_id} onChange={setL('agency_id')} disabled={chosen && chosen.recruiter_type !== 'AGENCY'}><option value="">None</option>{agencies.map((a) => <option key={a.agency_id} value={a.agency_id}>{a.agency_name}</option>)}</select></label>
          </div>
          <div className="row">
            <label className="grow">Start date<input type="date" value={link.start_date} onChange={setL('start_date')} required /></label>
            <label className="grow">End date (optional)<input type="date" value={link.end_date} onChange={setL('end_date')} /></label>
          </div>
          <button className="btn">Link</button>
        </form>
      </section>
      <section className="card profile-section" style={{ marginTop: 16 }}>
        <h3>Give a user a recruiter profile</h3>
        <form onSubmit={addProfile}>
          <div className="row">
            <label className="grow">User e-mail<input type="email" value={np.email} onChange={(e) => setNp({ ...np, email: e.target.value })} required /></label>
            <label className="grow">Type<select value={np.recruiter_type} onChange={(e) => setNp({ ...np, recruiter_type: e.target.value })}>{['INTERNAL', 'AGENCY', 'FREELANCE'].map((t) => <option key={t} value={t}>{cap(t)}</option>)}</select></label>
            <label className="grow">Title<input value={np.professional_title} onChange={(e) => setNp({ ...np, professional_title: e.target.value })} /></label>
          </div>
          <button className="btn">Create profile</button>
        </form>
      </section>
    </>
  );
}

// ------------------------------------------------------------------ reference data (form built from the server's table description)
function Reference() {
  const [meta, setMeta] = useState([]); const [key, setKey] = useState('skills'); const [data, setData] = useState(null); const [form, setForm] = useState({}); const [editing, setEditing] = useState(null);
  const t = meta.find((m) => m.key === key);
  const load = useCallback(() => api(`/admin/reference/${key}`).then(setData), [key]);
  const { run, banner, setError } = useRunner(load);
  useEffect(() => { api('/admin/reference/meta').then(setMeta).catch(() => {}); }, []);
  useEffect(() => { setData(null); setForm({}); setEditing(null); setError(''); load().catch(() => {}); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!t) return <p className="muted">Loading…</p>;

  const label = (c, v) => { if (v === null || v === undefined || v === '') return '—'; if (c.type === 'bool') return v ? 'Yes' : 'No'; if (c.type === 'fk') return data?.options[c.name]?.find((o) => o.value === v)?.label ?? v; return String(v); };
  const startEdit = (row) => { setEditing(row[t.pk]); setForm(Object.fromEntries(t.columns.map((c) => [c.name, row[c.name] ?? (c.type === 'bool' ? 0 : '')]))); };
  const save = async (e) => {
    e.preventDefault();
    const ok = await run(() => editing ? api(`/admin/reference/${key}/${editing}`, { method: 'PATCH', body: form }) : api(`/admin/reference/${key}`, { method: 'POST', body: form }), editing ? 'Saved' : 'Added');
    if (ok) { setEditing(null); setForm({}); }
  };
  const input = (c) => {
    const v = form[c.name] ?? '';
    const set = (x) => setForm({ ...form, [c.name]: x });
    if (c.type === 'bool') return <label className="check"><input type="checkbox" checked={!!form[c.name]} onChange={(e) => set(e.target.checked ? 1 : 0)} /> {c.label}</label>;
    return (
      <label key={c.name} className="grow">{c.label}{c.required ? ' *' : ''}
        {c.type === 'select' ? <select value={v} onChange={(e) => set(e.target.value)}><option value="">Choose…</option>{c.options.map((o) => <option key={o} value={o}>{tidy(o)}</option>)}</select>
          : c.type === 'fk' ? <select value={v} onChange={(e) => set(e.target.value)}><option value="">{c.required ? 'Choose…' : 'None'}</option>{data?.options[c.name]?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
          : c.type === 'longtext' ? <textarea rows="3" value={v} onChange={(e) => set(e.target.value)} />
          : <input type={c.type === 'int' || c.type === 'decimal' ? 'number' : 'text'} step={c.type === 'decimal' ? '0.01' : undefined} value={v} maxLength={c.max} onChange={(e) => set(e.target.value)} />}
      </label>
    );
  };

  return (
    <section className="card profile-section">
      <div className="page-head"><h3>Reference data</h3>
        <select value={key} onChange={(e) => setKey(e.target.value)} style={{ maxWidth: 260 }}>{meta.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}</select></div>
      {t.note && <p className="muted small">{t.note}</p>}
      {banner}
      <div className="table-wrap"><table className="table">
        <thead><tr>{t.columns.map((c) => <th key={c.name}>{c.label}</th>)}<th /></tr></thead>
        <tbody>{data?.rows.map((row) => (
          <tr key={row[t.pk]}>
            {t.columns.map((c) => <td key={c.name} className="small">{c.type === 'longtext' ? String(row[c.name] ?? '—').slice(0, 60) : label(c, row[c.name])}</td>)}
            <td><div className="inline" style={{ marginTop: 0 }}>
              <button className="btn btn-outline" onClick={() => startEdit(row)}>Edit</button>
              {!t.noDelete && <button className="btn btn-outline" onClick={() => window.confirm('Delete this row?') && run(() => api(`/admin/reference/${key}/${row[t.pk]}`, { method: 'DELETE' }), 'Deleted')}>Delete</button>}
            </div></td>
          </tr>))}</tbody>
      </table></div>
      {data && data.rows.length === 0 && <p className="muted">No rows yet.</p>}
      <form className="subform" onSubmit={save}>
        <strong>{editing ? 'Edit row' : 'Add a row'}</strong>
        <div className="row" style={{ flexWrap: 'wrap' }}>{t.columns.filter((c) => c.type !== 'bool').map(input)}</div>
        {t.columns.filter((c) => c.type === 'bool').map((c) => <div key={c.name}>{input(c)}</div>)}
        <div className="inline"><button className="btn">{editing ? 'Save changes' : 'Add'}</button>{editing && <button type="button" className="btn btn-outline" onClick={() => { setEditing(null); setForm({}); }}>Cancel</button>}</div>
      </form>
    </section>
  );
}
