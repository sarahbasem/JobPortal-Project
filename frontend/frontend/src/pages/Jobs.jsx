import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import JobCard from '../components/JobCard.jsx';

export default function Jobs() {
  const [params, setParams] = useSearchParams();
  const [lookups, setLookups] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState(params.get('q') || '');
  const [minSalary, setMinSalary] = useState(params.get('min_salary') || '');

  useEffect(() => { api('/lookups').then(setLookups).catch(() => {}); }, []);

  const qs = params.toString();
  useEffect(() => {
    setLoading(true);
    api(`/jobs?${qs}`)
      .then((d) => { setData(d); setError(''); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [qs]);

  // The URL is the single source of truth for filters, so the back button and shared links work.
  function update(changes) {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) (v ? p.set(k, v) : p.delete(k));
    p.delete('page');
    setParams(p);
  }
  function submitText(e) {
    e.preventDefault();
    update({ q: q.trim(), min_salary: minSalary });
  }
  function clearAll() {
    setQ(''); setMinSalary(''); setParams({});
  }
  function goPage(n) {
    const p = new URLSearchParams(params);
    p.set('page', n);
    setParams(p);
    window.scrollTo({ top: 0 });
  }

  const select = (key, label, items, valueKey, labelKey) => (
    <label>{label}
      <select value={params.get(key) || ''} onChange={(e) => update({ [key]: e.target.value })}>
        <option value="">Any</option>
        {items?.map((i) => <option key={i[valueKey]} value={i[valueKey]}>{typeof labelKey === 'function' ? labelKey(i) : i[labelKey]}</option>)}
      </select>
    </label>
  );

  return (
    <div className="layout">
      <aside className="filters card">
        <form onSubmit={submitText}>
          <label>Search
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title, company or keyword" />
          </label>
          <label>Minimum salary
            <input type="number" min="0" value={minSalary} onChange={(e) => setMinSalary(e.target.value)} placeholder="e.g. 20000" />
          </label>
          <button className="btn btn-block">Search</button>
        </form>
        <hr />
        {select('category_id', 'Category', lookups?.categories, 'category_id', 'category_name')}
        {select('job_type_id', 'Job type', lookups?.jobTypes, 'job_type_id', 'type_name')}
        {select('experience_level_id', 'Experience level', lookups?.experienceLevels, 'experience_level_id', 'level_name')}
        <label>Work mode
          <select value={params.get('work_mode') || ''} onChange={(e) => update({ work_mode: e.target.value })}>
            <option value="">Any</option>
            <option value="ONSITE">On-site</option>
            <option value="HYBRID">Hybrid</option>
            <option value="REMOTE">Remote</option>
          </select>
        </label>
        {select('city_id', 'City', lookups?.cities, 'city_id', (c) => `${c.city_name}, ${c.country_name}`)}
        {select('skill_id', 'Skill', lookups?.skills, 'skill_id', 'skill_name')}
        <button type="button" className="btn btn-outline btn-block" onClick={clearAll}>Clear filters</button>
      </aside>

      <section className="results">
        <h2>
          Jobs {data && <small className="muted">({data.total} found)</small>}
        </h2>
        {error && <p className="error">{error}</p>}
        {loading && !data && <p className="muted">Loading…</p>}
        {data && data.jobs.length === 0 && <p className="muted">No jobs match these filters. Try removing some.</p>}
        <div className={`list ${loading ? 'dim' : ''}`}>
          {data?.jobs.map((j) => <JobCard key={j.job_id} job={j} />)}
        </div>
        {data && data.pages > 1 && (
          <div className="pager">
            <button className="btn btn-outline" disabled={data.page <= 1} onClick={() => goPage(data.page - 1)}>← Previous</button>
            <span className="muted">Page {data.page} of {data.pages}</span>
            <button className="btn btn-outline" disabled={data.page >= data.pages} onClick={() => goPage(data.page + 1)}>Next →</button>
          </div>
        )}
      </section>
    </div>
  );
}
