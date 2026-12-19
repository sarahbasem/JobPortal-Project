import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState('seeker');
  const [form, setForm] = useState({ first_name: '', last_name: '', email: '', password: '', confirm: '', company_name: '', industry_id: '' });
  const [industries, setIndustries] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/lookups').then((l) => setIndustries(l.industries)).catch(() => {});
  }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (form.password.length < 8) return setError('Password must be at least 8 characters');
    if (form.password !== form.confirm) return setError('Passwords do not match');
    if (role === 'employer' && (!form.company_name || !form.industry_id)) return setError('Enter your company name and industry');

    const body = { first_name: form.first_name, last_name: form.last_name, email: form.email, password: form.password, role };
    if (role === 'employer') body.company = { company_name: form.company_name, industry_id: Number(form.industry_id) };
    setBusy(true);
    try {
      await register(body);
      navigate('/');
    } catch (err) {
      setError(err.status === 409 ? 'This e-mail is already registered' : err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="form-card">
      <h2>Create your account</h2>
      <div className="toggle">
        <button type="button" className={role === 'seeker' ? 'active' : ''} onClick={() => setRole('seeker')}>I'm looking for a job</button>
        <button type="button" className={role === 'employer' ? 'active' : ''} onClick={() => setRole('employer')}>I'm hiring</button>
      </div>
      <form onSubmit={submit}>
        <div className="row">
          <label>First name<input value={form.first_name} onChange={set('first_name')} required /></label>
          <label>Last name<input value={form.last_name} onChange={set('last_name')} required /></label>
        </div>
        <label>E-mail<input type="email" value={form.email} onChange={set('email')} required /></label>
        {role === 'employer' && (
          <>
            <label>Company name<input value={form.company_name} onChange={set('company_name')} required /></label>
            <label>Industry
              <select value={form.industry_id} onChange={set('industry_id')} required>
                <option value="">Select…</option>
                {industries.map((i) => <option key={i.industry_id} value={i.industry_id}>{i.industry_name}</option>)}
              </select>
            </label>
          </>
        )}
        <div className="row">
          <label>Password<input type="password" value={form.password} onChange={set('password')} required /></label>
          <label>Confirm password<input type="password" value={form.confirm} onChange={set('confirm')} required /></label>
        </div>
        {error && <p className="error">{error}</p>}
        <button className="btn btn-block" disabled={busy}>{busy ? 'Creating…' : 'Sign up'}</button>
      </form>
      <p className="muted">Already registered? <Link to="/login">Log in</Link></p>
    </div>
  );
}
