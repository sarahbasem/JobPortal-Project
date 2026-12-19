import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { shortDate, cap } from '../format.js';

const SIZES = ['1-10', '11-50', '51-200', '201-500', '501-1000', '1001+'];
const VERIFY = { VERIFIED: 'status-hired', PENDING: 'status-submitted', UNVERIFIED: 'status-withdrawn', REJECTED: 'status-rejected' };

export default function Company() {
  const [list, setList] = useState(null);
  const [lk, setLk] = useState(null);
  const [idx, setIdx] = useState(0);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(() => api('/company/mine').then(setList).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); api('/lookups').then(setLk).catch(() => {}); }, [load]);

  async function run(fn, ok = 'Saved') {
    setError(''); setMsg('');
    try { await fn(); await load(); setMsg(ok); setTimeout(() => setMsg(''), 2500); return true; } catch (e) { setError(e.message); return false; }
  }
  if (!list || !lk) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;
  const c = list[idx] || list[0];
  const manage = c.can_manage;

  return (
    <div className="profile">
      <div className="page-head">
        <h2>{c.company_name} <span className={`badge ${VERIFY[c.verification_status]}`}>{cap(c.verification_status)}</span></h2>
        {list.length > 1 && <select value={idx} onChange={(e) => setIdx(Number(e.target.value))} style={{ maxWidth: 260 }}>{list.map((x, i) => <option key={x.company_id} value={i}>{x.company_name}</option>)}</select>}
      </div>
      {!manage && <p className="muted small">You act for this company as a recruiter, so you can view it but not change it.</p>}
      {msg && <p className="ok-msg">{msg}</p>}
      {error && <p className="error">{error}</p>}
      <ProfileCard key={c.company_id} c={c} manage={manage} run={run} />
      <Locations c={c} lk={lk} manage={manage} run={run} />
      <Departments c={c} manage={manage} run={run} />
      <Team c={c} manage={manage} run={run} />
    </div>
  );
}

function ProfileCard({ c, manage, run }) {
  const [f, setF] = useState({ company_name: c.company_name, description: c.description || '', website_url: c.website_url || '', company_size: c.company_size || '', founded_year: c.founded_year || '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = (e) => {
    e.preventDefault();
    run(() => api(`/company/${c.company_id}`, { method: 'PATCH', body: { ...f, founded_year: f.founded_year === '' ? null : Number(f.founded_year), company_size: f.company_size || null } }));
  };
  return (
    <section className="card profile-section">
      <h3>Company profile</h3>
      <p className="muted small">{c.industry_name}{c.registration_number ? ` · registration ${c.registration_number}` : ''}</p>
      <form onSubmit={save}>
        <div className="row">
          <label className="grow">Name<input value={f.company_name} onChange={set('company_name')} disabled={!manage} required /></label>
          <label className="grow">Website<input value={f.website_url} onChange={set('website_url')} disabled={!manage} placeholder="https://…" /></label>
        </div>
        <div className="row">
          <label className="grow">Size<select value={f.company_size} onChange={set('company_size')} disabled={!manage}><option value="">—</option>{SIZES.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label className="grow">Founded<input type="number" min="1800" max="2100" value={f.founded_year} onChange={set('founded_year')} disabled={!manage} /></label>
        </div>
        <label>About the company<textarea rows="4" value={f.description} onChange={set('description')} disabled={!manage} /></label>
        {manage && <button className="btn">Save</button>}
      </form>
    </section>
  );
}

function Locations({ c, lk, manage, run }) {
  const [f, setF] = useState({ city_id: '', address_line: '', postal_code: '', is_headquarters: false });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const add = async (e) => {
    e.preventDefault();
    if (await run(() => api(`/company/${c.company_id}/locations`, { method: 'POST', body: { ...f, city_id: Number(f.city_id) } }), 'Location added')) setF({ city_id: '', address_line: '', postal_code: '', is_headquarters: false });
  };
  return (
    <section className="card profile-section">
      <h3>Offices</h3>
      {c.locations.length === 0 && <p className="muted small">No offices added.</p>}
      {c.locations.map((l) => (
        <div key={l.company_location_id} className="entry">
          <div><strong>{l.address_line}</strong>{l.is_headquarters ? <span className="tag tag-req" style={{ marginLeft: 6 }}>Headquarters</span> : null}<div className="muted small">{l.city_name}, {l.country_name}{l.postal_code ? ` · ${l.postal_code}` : ''}</div></div>
          {manage && (
            <div className="inline" style={{ marginTop: 0 }}>
              {!l.is_headquarters && <button className="btn btn-outline" onClick={() => run(() => api(`/company/${c.company_id}/locations/${l.company_location_id}/headquarters`, { method: 'PATCH' }), 'Headquarters changed')}>Make headquarters</button>}
              <button className="btn btn-outline" onClick={() => window.confirm('Delete this office?') && run(() => api(`/company/${c.company_id}/locations/${l.company_location_id}`, { method: 'DELETE' }), 'Removed')}>Delete</button>
            </div>
          )}
        </div>
      ))}
      {manage && (
        <form className="subform" onSubmit={add}>
          <div className="row">
            <label className="grow">City<select value={f.city_id} onChange={set('city_id')} required><option value="">Choose…</option>{lk.cities.map((x) => <option key={x.city_id} value={x.city_id}>{x.city_name}, {x.country_name}</option>)}</select></label>
            <label className="grow">Address<input value={f.address_line} onChange={set('address_line')} required /></label>
            <label>Postal code<input value={f.postal_code} onChange={set('postal_code')} style={{ maxWidth: 130 }} /></label>
          </div>
          <label className="check"><input type="checkbox" checked={f.is_headquarters} onChange={(e) => setF({ ...f, is_headquarters: e.target.checked })} /> This is the headquarters</label>
          <button className="btn">Add office</button>
        </form>
      )}
    </section>
  );
}

function Departments({ c, manage, run }) {
  const [name, setName] = useState('');
  const add = async (e) => { e.preventDefault(); if (await run(() => api(`/company/${c.company_id}/departments`, { method: 'POST', body: { department_name: name } }), 'Department added')) setName(''); };
  return (
    <section className="card profile-section">
      <h3>Departments</h3>
      <div className="tags">
        {c.departments.length === 0 && <span className="muted small">No departments yet.</span>}
        {c.departments.map((d) => (
          <span key={d.department_id} className="tag">{d.department_name}
            {manage && <button className="tag-btn" title="Delete" onClick={() => window.confirm(`Delete ${d.department_name}? Members keep their seat.`) && run(() => api(`/company/${c.company_id}/departments/${d.department_id}`, { method: 'DELETE' }), 'Removed')}>✕</button>}
          </span>
        ))}
      </div>
      {manage && (
        <form className="inline" onSubmit={add}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New department, e.g. Engineering" required />
          <button className="btn">Add</button>
        </form>
      )}
    </section>
  );
}

function Team({ c, manage, run }) {
  const [f, setF] = useState({ email: '', job_title: '', department_id: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const add = async (e) => {
    e.preventDefault();
    if (await run(() => api(`/company/${c.company_id}/members`, { method: 'POST', body: { email: f.email, job_title: f.job_title || null, department_id: f.department_id ? Number(f.department_id) : null } }), 'Member added')) setF({ email: '', job_title: '', department_id: '' });
  };
  const setDept = (m, v) => run(() => api(`/company/${c.company_id}/members/${m.company_member_id}`, { method: 'PATCH', body: { department_id: v ? Number(v) : null } }));
  return (
    <section className="card profile-section">
      <h3>Team</h3>
      {c.members.map((m) => (
        <div key={m.company_member_id} className="entry">
          <div><strong>{m.first_name} {m.last_name}</strong> <span className="muted">· {m.email}</span><div className="muted small">{m.job_title || 'Member'} · {cap(m.membership_status)}{m.joined_at ? ` · joined ${shortDate(m.joined_at)}` : ''}</div></div>
          {manage && (
            <div className="inline" style={{ marginTop: 0 }}>
              <select value={m.department_id || ''} onChange={(e) => setDept(m, e.target.value)} style={{ maxWidth: 190 }}><option value="">No department</option>{c.departments.map((d) => <option key={d.department_id} value={d.department_id}>{d.department_name}</option>)}</select>
              <button className="btn btn-outline" onClick={() => window.confirm(`Remove ${m.first_name} from the company? This cannot be undone.`) && run(() => api(`/company/${c.company_id}/members/${m.company_member_id}`, { method: 'DELETE' }), 'Member removed')}>Remove</button>
            </div>
          )}
        </div>
      ))}
      {manage && (
        <form className="subform" onSubmit={add}>
          <p className="muted small">Add a person who already has an account on the portal.</p>
          <div className="row">
            <label className="grow">E-mail<input type="email" value={f.email} onChange={set('email')} required /></label>
            <label className="grow">Job title<input value={f.job_title} onChange={set('job_title')} /></label>
            <label className="grow">Department<select value={f.department_id} onChange={set('department_id')}><option value="">None</option>{c.departments.map((d) => <option key={d.department_id} value={d.department_id}>{d.department_name}</option>)}</select></label>
          </div>
          <button className="btn">Add member</button>
        </form>
      )}
    </section>
  );
}
