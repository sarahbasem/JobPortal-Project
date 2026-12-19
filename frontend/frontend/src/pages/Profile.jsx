import { useEffect, useState, useCallback } from 'react';
import { api } from '../api.js';
import { shortDate, cap } from '../format.js';

const EMP_TYPES = ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP', 'VOLUNTEER', 'FREELANCE'];
const SKILL_LEVELS = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'];
const LANG_LEVELS = ['BASIC', 'INTERMEDIATE', 'ADVANCED', 'FLUENT'];
const label = (s) => cap(s.replace('_', ' ').replace('_', ' '));
const dateOnly = (d) => (d ? String(d).slice(0, 10) : '');

function Section({ title, children }) {
  return (
    <section className="card profile-section">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

export default function Profile() {
  const [p, setP] = useState(null);
  const [lookups, setLookups] = useState(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => setP(await api('/profile')), []);
  useEffect(() => {
    load().catch((e) => setError(e.message));
    api('/lookups').then(setLookups).catch((e) => setError(e.message));
  }, [load]);

  // Run an API call, show success/error, then reload the profile.
  async function run(fn, ok = 'Saved') {
    setError(''); setMsg('');
    try { await fn(); await load(); setMsg(ok); setTimeout(() => setMsg(''), 2500); return true; }
    catch (e) { setError(e.message); return false; }
  }

  if (!p || !lookups) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;

  return (
    <div className="profile">
      <div className="page-head"><h2>My profile</h2></div>
      {msg && <p className="ok-msg">{msg}</p>}
      {error && <p className="error">{error}</p>}

      <BasicInfo p={p} run={run} />
      <Skills p={p} lookups={lookups} run={run} />
      <Experiences p={p} run={run} />
      <Educations p={p} run={run} />
      <Certifications p={p} run={run} />
      <Languages p={p} lookups={lookups} run={run} />
      <Resumes p={p} run={run} />
      <Preferences p={p} lookups={lookups} run={run} />
    </div>
  );
}

function BasicInfo({ p, run }) {
  const [f, setF] = useState({
    first_name: p.first_name, last_name: p.last_name, phone: p.phone || '',
    current_job_title: p.current_job_title || '', years_of_experience: p.years_of_experience ?? '',
    professional_summary: p.professional_summary || '', profile_visibility: p.profile_visibility,
  });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = (e) => {
    e.preventDefault();
    run(() => api('/profile', {
      method: 'PUT',
      body: { ...f, phone: f.phone || null, current_job_title: f.current_job_title || null,
        years_of_experience: f.years_of_experience === '' ? null : Number(f.years_of_experience),
        professional_summary: f.professional_summary || null },
    }));
  };
  return (
    <Section title="Basic information">
      <form onSubmit={save}>
        <div className="row">
          <label className="grow">First name<input value={f.first_name} onChange={set('first_name')} required /></label>
          <label className="grow">Last name<input value={f.last_name} onChange={set('last_name')} required /></label>
        </div>
        <p className="muted small">E-mail: {p.email} (cannot be changed here)</p>
        <div className="row">
          <label className="grow">Phone<input value={f.phone} onChange={set('phone')} /></label>
          <label className="grow">Current job title<input value={f.current_job_title} onChange={set('current_job_title')} /></label>
        </div>
        <div className="row">
          <label className="grow">Years of experience<input type="number" min="0" step="0.5" value={f.years_of_experience} onChange={set('years_of_experience')} /></label>
          <label className="grow">Profile visibility
            <select value={f.profile_visibility} onChange={set('profile_visibility')}>
              <option value="PUBLIC">Public</option>
              <option value="RECRUITERS_ONLY">Recruiters only</option>
              <option value="PRIVATE">Private</option>
            </select>
          </label>
        </div>
        <label>Professional summary<textarea rows="4" value={f.professional_summary} onChange={set('professional_summary')} /></label>
        <button className="btn">Save</button>
      </form>
    </Section>
  );
}

function Skills({ p, lookups, run }) {
  const [skillId, setSkillId] = useState('');
  const [level, setLevel] = useState('INTERMEDIATE');
  const [years, setYears] = useState('');
  const have = new Set(p.skills.map((s) => s.skill_id));
  const add = async (e) => {
    e.preventDefault();
    if (!skillId) return;
    const ok = await run(() => api(`/profile/skills/${skillId}`, {
      method: 'PUT', body: { proficiency_level: level, years_used: years === '' ? null : Number(years) } }));
    if (ok) { setSkillId(''); setYears(''); }
  };
  return (
    <Section title="Skills">
      <div className="tags">
        {p.skills.length === 0 && <span className="muted">No skills yet.</span>}
        {p.skills.map((s) => (
          <span key={s.skill_id} className="tag">
            {s.skill_name}{s.proficiency_level ? ` · ${cap(s.proficiency_level)}` : ''}
            <button className="tag-btn" title="Remove" onClick={() => run(() => api(`/profile/skills/${s.skill_id}`, { method: 'DELETE' }), 'Removed')}>✕</button>
          </span>
        ))}
      </div>
      <form className="inline" onSubmit={add}>
        <select value={skillId} onChange={(e) => setSkillId(e.target.value)}>
          <option value="">Choose a skill…</option>
          {lookups.skills.filter((s) => !have.has(s.skill_id)).map((s) => <option key={s.skill_id} value={s.skill_id}>{s.skill_name}</option>)}
        </select>
        <select value={level} onChange={(e) => setLevel(e.target.value)}>{SKILL_LEVELS.map((l) => <option key={l} value={l}>{cap(l)}</option>)}</select>
        <input type="number" min="0" step="0.5" placeholder="Years" style={{ width: 80 }} value={years} onChange={(e) => setYears(e.target.value)} />
        <button className="btn">Add</button>
      </form>
    </Section>
  );
}

function Experiences({ p, run }) {
  const empty = { employer_name: '', job_title: '', employment_type: 'FULL_TIME', start_date: '', end_date: '', responsibilities: '', achievements: '' };
  const [f, setF] = useState(empty);
  const [open, setOpen] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const add = async (e) => {
    e.preventDefault();
    if (await run(() => api('/profile/experiences', { method: 'POST', body: f }))) { setF(empty); setOpen(false); }
  };
  return (
    <Section title="Work experience">
      {p.experiences.length === 0 && <p className="muted">Nothing added yet.</p>}
      {p.experiences.map((x) => (
        <div key={x.experience_id} className="entry">
          <div>
            <strong>{x.job_title}</strong> · {x.employer_name} <span className="tag">{label(x.employment_type)}</span>
            <div className="muted small">{shortDate(x.start_date)} – {x.end_date ? shortDate(x.end_date) : 'Present'}</div>
            {x.responsibilities && <p className="prewrap small">{x.responsibilities}</p>}
          </div>
          <button className="btn btn-outline" onClick={() => run(() => api(`/profile/experiences/${x.experience_id}`, { method: 'DELETE' }), 'Removed')}>Delete</button>
        </div>
      ))}
      {!open ? <button className="btn btn-outline" onClick={() => setOpen(true)}>+ Add experience</button> : (
        <form onSubmit={add} className="subform">
          <div className="row">
            <label className="grow">Job title<input value={f.job_title} onChange={set('job_title')} required /></label>
            <label className="grow">Employer<input value={f.employer_name} onChange={set('employer_name')} required /></label>
          </div>
          <div className="row">
            <label className="grow">Type<select value={f.employment_type} onChange={set('employment_type')}>{EMP_TYPES.map((t) => <option key={t} value={t}>{label(t)}</option>)}</select></label>
            <label className="grow">Start date<input type="date" value={f.start_date} onChange={set('start_date')} required /></label>
            <label className="grow">End date (empty = current)<input type="date" value={f.end_date} onChange={set('end_date')} /></label>
          </div>
          <label>Responsibilities<textarea rows="2" value={f.responsibilities} onChange={set('responsibilities')} /></label>
          <label>Achievements<textarea rows="2" value={f.achievements} onChange={set('achievements')} /></label>
          <div className="inline"><button className="btn">Add</button><button type="button" className="btn btn-outline" onClick={() => setOpen(false)}>Cancel</button></div>
        </form>
      )}
    </Section>
  );
}

function Educations({ p, run }) {
  const empty = { institution_name: '', degree: '', field_of_study: '', start_date: '', end_date: '', grade: '' };
  const [f, setF] = useState(empty);
  const [open, setOpen] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const add = async (e) => {
    e.preventDefault();
    if (await run(() => api('/profile/educations', { method: 'POST', body: f }))) { setF(empty); setOpen(false); }
  };
  return (
    <Section title="Education">
      {p.educations.length === 0 && <p className="muted">Nothing added yet.</p>}
      {p.educations.map((x) => (
        <div key={x.education_id} className="entry">
          <div>
            <strong>{x.degree}</strong>{x.field_of_study ? `, ${x.field_of_study}` : ''} · {x.institution_name}
            <div className="muted small">{shortDate(x.start_date)} – {x.end_date ? shortDate(x.end_date) : 'Present'}{x.grade ? ` · Grade: ${x.grade}` : ''}</div>
          </div>
          <button className="btn btn-outline" onClick={() => run(() => api(`/profile/educations/${x.education_id}`, { method: 'DELETE' }), 'Removed')}>Delete</button>
        </div>
      ))}
      {!open ? <button className="btn btn-outline" onClick={() => setOpen(true)}>+ Add education</button> : (
        <form onSubmit={add} className="subform">
          <div className="row">
            <label className="grow">Institution<input value={f.institution_name} onChange={set('institution_name')} required /></label>
            <label className="grow">Degree<input value={f.degree} onChange={set('degree')} required /></label>
          </div>
          <div className="row">
            <label className="grow">Field of study<input value={f.field_of_study} onChange={set('field_of_study')} /></label>
            <label className="grow">Grade<input value={f.grade} onChange={set('grade')} /></label>
          </div>
          <div className="row">
            <label className="grow">Start date<input type="date" value={f.start_date} onChange={set('start_date')} required /></label>
            <label className="grow">End date (empty = studying)<input type="date" value={f.end_date} onChange={set('end_date')} /></label>
          </div>
          <div className="inline"><button className="btn">Add</button><button type="button" className="btn btn-outline" onClick={() => setOpen(false)}>Cancel</button></div>
        </form>
      )}
    </Section>
  );
}

function Certifications({ p, run }) {
  const empty = { certification_name: '', issuing_organization: '', issue_date: '', expiry_date: '', credential_url: '' };
  const [f, setF] = useState(empty);
  const [open, setOpen] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const add = async (e) => {
    e.preventDefault();
    if (await run(() => api('/profile/certifications', { method: 'POST', body: f }))) { setF(empty); setOpen(false); }
  };
  return (
    <Section title="Certifications">
      {p.certifications.length === 0 && <p className="muted">Nothing added yet.</p>}
      {p.certifications.map((x) => (
        <div key={x.certification_id} className="entry">
          <div>
            <strong>{x.certification_name}</strong> · {x.issuing_organization}
            <div className="muted small">Issued {shortDate(x.issue_date)}{x.expiry_date ? ` · expires ${shortDate(x.expiry_date)}` : ''}</div>
          </div>
          <button className="btn btn-outline" onClick={() => run(() => api(`/profile/certifications/${x.certification_id}`, { method: 'DELETE' }), 'Removed')}>Delete</button>
        </div>
      ))}
      {!open ? <button className="btn btn-outline" onClick={() => setOpen(true)}>+ Add certification</button> : (
        <form onSubmit={add} className="subform">
          <div className="row">
            <label className="grow">Name<input value={f.certification_name} onChange={set('certification_name')} required /></label>
            <label className="grow">Issuing organization<input value={f.issuing_organization} onChange={set('issuing_organization')} required /></label>
          </div>
          <div className="row">
            <label className="grow">Issue date<input type="date" value={f.issue_date} onChange={set('issue_date')} required /></label>
            <label className="grow">Expiry date (optional)<input type="date" value={f.expiry_date} onChange={set('expiry_date')} /></label>
          </div>
          <label>Credential URL (optional)<input value={f.credential_url} onChange={set('credential_url')} /></label>
          <div className="inline"><button className="btn">Add</button><button type="button" className="btn btn-outline" onClick={() => setOpen(false)}>Cancel</button></div>
        </form>
      )}
    </Section>
  );
}

function Languages({ p, lookups, run }) {
  const [langId, setLangId] = useState('');
  const [level, setLevel] = useState('INTERMEDIATE');
  const [native, setNative] = useState(false);
  const have = new Set(p.languages.map((l) => l.language_id));
  const add = async (e) => {
    e.preventDefault();
    if (!langId) return;
    // Database rule: a native language must be FLUENT.
    const lvl = native ? 'FLUENT' : level;
    if (await run(() => api(`/profile/languages/${langId}`, { method: 'PUT', body: { proficiency_level: lvl, is_native: native } }))) {
      setLangId(''); setNative(false);
    }
  };
  return (
    <Section title="Languages">
      <div className="tags">
        {p.languages.length === 0 && <span className="muted">No languages yet.</span>}
        {p.languages.map((l) => (
          <span key={l.language_id} className="tag">
            {l.language_name} · {l.is_native ? 'Native' : cap(l.proficiency_level)}
            <button className="tag-btn" title="Remove" onClick={() => run(() => api(`/profile/languages/${l.language_id}`, { method: 'DELETE' }), 'Removed')}>✕</button>
          </span>
        ))}
      </div>
      <form className="inline" onSubmit={add}>
        <select value={langId} onChange={(e) => setLangId(e.target.value)}>
          <option value="">Choose a language…</option>
          {lookups.languages.filter((l) => !have.has(l.language_id)).map((l) => <option key={l.language_id} value={l.language_id}>{l.language_name}</option>)}
        </select>
        <select value={native ? 'FLUENT' : level} disabled={native} onChange={(e) => setLevel(e.target.value)}>{LANG_LEVELS.map((l) => <option key={l} value={l}>{cap(l)}</option>)}</select>
        <label className="check"><input type="checkbox" checked={native} onChange={(e) => setNative(e.target.checked)} /> Native</label>
        <button className="btn">Add</button>
      </form>
    </Section>
  );
}

function Resumes({ p, run }) {
  const [f, setF] = useState({ file_name: '', file_url: '', file_type: 'PDF', is_default: false });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const add = async (e) => {
    e.preventDefault();
    if (await run(() => api('/profile/resumes', { method: 'POST', body: f }))) setF({ file_name: '', file_url: '', file_type: 'PDF', is_default: false });
  };
  return (
    <Section title="Resumes">
      <p className="muted small">Real file upload is not built yet: you register the file name and a link to it (for example a shared-drive URL).</p>
      {p.resumes.length === 0 && <p className="muted">No resumes yet.</p>}
      {p.resumes.map((r) => (
        <div key={r.resume_id} className="entry">
          <div>
            <strong>{r.file_name}</strong> <span className="tag">{r.file_type}</span> <span className="muted small">v{r.version_number} · {shortDate(r.uploaded_at)}</span>
            {r.is_default ? <span className="tag tag-req">Default</span> : null}
          </div>
          <div className="inline" style={{ marginTop: 0 }}>
            {!r.is_default && <button className="btn btn-outline" onClick={() => run(() => api(`/profile/resumes/${r.resume_id}/default`, { method: 'PATCH' }), 'Default resume changed')}>Make default</button>}
            <button className="btn btn-outline" onClick={() => run(() => api(`/profile/resumes/${r.resume_id}`, { method: 'DELETE' }), 'Removed')}>Delete</button>
          </div>
        </div>
      ))}
      <form onSubmit={add} className="subform">
        <div className="row">
          <label className="grow">File name<input value={f.file_name} onChange={set('file_name')} placeholder="My_CV.pdf" required /></label>
          <label>Type<select value={f.file_type} onChange={set('file_type')}><option>PDF</option><option>DOC</option><option>DOCX</option></select></label>
        </div>
        <label>File link<input value={f.file_url} onChange={set('file_url')} placeholder="https://…" required /></label>
        <label className="check"><input type="checkbox" checked={f.is_default} onChange={(e) => setF({ ...f, is_default: e.target.checked })} /> Make this my default resume</label>
        <button className="btn">Add resume</button>
      </form>
    </Section>
  );
}

function Preferences({ p, lookups, run }) {
  const pr = p.preferences || {};
  const [f, setF] = useState({
    preferred_job_type_id: pr.preferred_job_type_id || '', preferred_category_id: pr.preferred_category_id || '',
    preferred_min_salary: pr.preferred_min_salary ?? '', preferred_max_salary: pr.preferred_max_salary ?? '',
    currency_id: pr.currency_id || '', work_mode: pr.work_mode || '', willing_to_relocate: !!pr.willing_to_relocate,
  });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = (e) => { e.preventDefault(); run(() => api('/profile/preferences', { method: 'PUT', body: f })); };
  return (
    <Section title="Job preferences">
      <form onSubmit={save}>
        <div className="row">
          <label className="grow">Job type
            <select value={f.preferred_job_type_id} onChange={set('preferred_job_type_id')}><option value="">Any</option>
              {lookups.jobTypes.map((t) => <option key={t.job_type_id} value={t.job_type_id}>{t.type_name}</option>)}</select></label>
          <label className="grow">Category
            <select value={f.preferred_category_id} onChange={set('preferred_category_id')}><option value="">Any</option>
              {lookups.categories.map((c) => <option key={c.category_id} value={c.category_id}>{c.category_name}</option>)}</select></label>
          <label className="grow">Work mode
            <select value={f.work_mode} onChange={set('work_mode')}><option value="">Any</option>
              <option value="ONSITE">On-site</option><option value="REMOTE">Remote</option><option value="HYBRID">Hybrid</option></select></label>
        </div>
        <div className="row">
          <label className="grow">Minimum salary<input type="number" min="0" value={f.preferred_min_salary} onChange={set('preferred_min_salary')} /></label>
          <label className="grow">Maximum salary<input type="number" min="0" value={f.preferred_max_salary} onChange={set('preferred_max_salary')} /></label>
          <label className="grow">Currency (needed with salary)
            <select value={f.currency_id} onChange={set('currency_id')}><option value="">—</option>
              {lookups.currencies.map((c) => <option key={c.currency_id} value={c.currency_id}>{c.currency_code}</option>)}</select></label>
        </div>
        <label className="check"><input type="checkbox" checked={f.willing_to_relocate} onChange={(e) => setF({ ...f, willing_to_relocate: e.target.checked })} /> Willing to relocate</label>
        <button className="btn">Save preferences</button>
      </form>
    </Section>
  );
}
