import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { shortDate } from '../format.js';

export default function SavedJobs() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');

  const load = () => api('/saved').then(setItems).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  async function remove(id) {
    await api(`/saved/${id}`, { method: 'DELETE' });
    load();
  }

  return (
    <>
      <h2>Saved jobs</h2>
      {error && <p className="error">{error}</p>}
      {items?.length === 0 && <p className="muted">Nothing saved yet. <Link to="/jobs">Browse jobs</Link></p>}
      <div className="list">
        {items?.map((j) => (
          <div key={j.job_id} className="card row-card">
            <div>
              <h3><Link to={`/jobs/${j.job_id}`}>{j.job_title}</Link></h3>
              <p className="company">{j.company_name}</p>
              <p className="muted small">Saved {shortDate(j.saved_at)}{j.publication_status !== 'PUBLISHED' ? ` · ${j.publication_status.toLowerCase()}` : ''}</p>
            </div>
            <div className="right"><button className="btn btn-outline" onClick={() => remove(j.job_id)}>Remove</button></div>
          </div>
        ))}
      </div>
    </>
  );
}
