import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';

const EMPTY = {
  company_id: '', job_title: '', job_description: '', category_id: '', job_type_id: '', experience_level_id: '',
  work_mode: 'HYBRID', minimum_salary: '', maximum_salary: '', currency_id: '', number_of_openings: 1, deadline: '',
};

export default function PostJob() {
  const navigate = useNavigate();
  const [lk, setLk] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [f, setF] = useState(EMPTY);
  const [skills, setSkills] = useState([]);       // [{ skill_id, is_required }]
  const [cities, setCities] = useState([]);       // [city_id]
  const [benefits, setBenefits] = useState([]);   // [benefit_id]
  const [questions, setQuestions] = useState([]); // [{ question_text, question_type, is_required }]
  const [intern, setIntern] = useState({ duration_weeks: 12, is_paid: true, monthly_stipend: '', stipend_currency_id: '', academic_credit_available: false, requires_university_enrollment: false, may_convert_to_full_time: false });
  const [vol, setVol] = useState({ cause_area: '', hours_per_week: 5, duration_weeks: 8, expenses_covered: false, provides_certificate: false });
  const [requirements, setRequirements] = useState([]); // [{ requirement_text, requirement_type, is_mandatory }]
  const [skillPick, setSkillPick] = useState('');
  const [cityPick, setCityPick] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([api('/lookups'), api('/employer/companies')]).then(([l, c]) => {
      setLk(l); setCompanies(c);
      setF((x) => ({ ...x, company_id: c[0]?.company_id ?? '', currency_id: l.currencies.find((k) => k.currency_code === 'EGP')?.currency_id ?? '' }));
    }).catch((e) => setError(e.message));
  }, []);
  if (!lk) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;

  const typeName = lk.jobTypes.find((t) => String(t.job_type_id) === String(f.job_type_id))?.type_name;
  const isIntern = typeName === 'Internship';
  const isVol = typeName === 'Volunteering';
  const noSalary = isIntern || isVol; // rule C7: pay for these types lives in the details block
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const skillName = (id) => lk.skills.find((s) => s.skill_id === id)?.skill_name;
  const cityLabel = (id) => { const c = lk.cities.find((x) => x.city_id === id); return c ? `${c.city_name}, ${c.country_name}` : ''; };

  async function submit(publish) {
    setError('');
    if (!f.company_id || !f.job_title.trim() || !f.job_description.trim() || !f.category_id || !f.job_type_id) {
      return setError('Please fill in the company, title, description, category and job type.');
    }
    if (!noSalary && (f.minimum_salary || f.maximum_salary) && !f.currency_id) return setError('Choose a currency for the salary.');
    if (isIntern && intern.is_paid && (!intern.monthly_stipend || !intern.stipend_currency_id)) return setError('Enter the monthly stipend and its currency, or mark the internship as unpaid.');
    if (isVol && !vol.cause_area.trim()) return setError('Enter the cause area for the volunteering role.');
    if (requirements.some((q) => !q.requirement_text.trim())) return setError('Every requirement needs text (or remove it).');
    if (questions.some((q) => !q.question_text.trim())) return setError('Every screening question needs text (or remove it).');

    const body = {
      company_id: Number(f.company_id), category_id: Number(f.category_id), job_type_id: Number(f.job_type_id),
      experience_level_id: f.experience_level_id ? Number(f.experience_level_id) : null,
      job_title: f.job_title.trim(), job_description: f.job_description.trim(), work_mode: f.work_mode,
      number_of_openings: Number(f.number_of_openings) || 1,
      application_deadline: f.deadline ? `${f.deadline} 23:59:59` : null,
      publish,
      skills: skills.map((s) => ({ skill_id: s.skill_id, is_required: s.is_required, importance_weight: s.is_required ? 4 : 2 })),
      locations: cities.map((id) => ({ city_id: id, location_type: f.work_mode })),
      benefit_ids: benefits,
      requirements,
      questions,
    };
    if (!noSalary && (f.minimum_salary || f.maximum_salary)) {
      body.minimum_salary = f.minimum_salary ? Number(f.minimum_salary) : null;
      body.maximum_salary = f.maximum_salary ? Number(f.maximum_salary) : null;
      body.currency_id = Number(f.currency_id);
    }
    if (isIntern) body.internship = { ...intern, monthly_stipend: intern.is_paid ? Number(intern.monthly_stipend) : null, stipend_currency_id: intern.is_paid ? Number(intern.stipend_currency_id) : null };
    if (isVol) body.volunteer = { ...vol, cause_area: vol.cause_area.trim() };

    setBusy(true);
    try {
      await api('/jobs', { method: 'POST', body });
      navigate('/employer');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="post-form">
      <Link to="/employer" className="muted">← Dashboard</Link>
      <h2>Post a job</h2>
      <form className="card" onSubmit={(e) => e.preventDefault()}>
        {companies.length > 1 && (
          <label>Company
            <select value={f.company_id} onChange={set('company_id')}>
              {companies.map((c) => <option key={c.company_id} value={c.company_id}>{c.company_name}</option>)}
            </select>
          </label>
        )}
        <label>Job title<input value={f.job_title} onChange={set('job_title')} /></label>
        <label>Description<textarea rows="6" value={f.job_description} onChange={set('job_description')} /></label>
        <div className="row">
          <label>Category
            <select value={f.category_id} onChange={set('category_id')}>
              <option value="">Select…</option>
              {lk.categories.map((c) => <option key={c.category_id} value={c.category_id}>{c.category_name}</option>)}
            </select>
          </label>
          <label>Job type
            <select value={f.job_type_id} onChange={set('job_type_id')}>
              <option value="">Select…</option>
              {lk.jobTypes.map((t) => <option key={t.job_type_id} value={t.job_type_id}>{t.type_name}</option>)}
            </select>
          </label>
        </div>
        <div className="row">
          <label>Experience level
            <select value={f.experience_level_id} onChange={set('experience_level_id')}>
              <option value="">Not specified</option>
              {lk.experienceLevels.map((l) => <option key={l.experience_level_id} value={l.experience_level_id}>{l.level_name}</option>)}
            </select>
          </label>
          <label>Work mode
            <select value={f.work_mode} onChange={set('work_mode')}>
              <option value="ONSITE">On-site</option><option value="HYBRID">Hybrid</option><option value="REMOTE">Remote</option>
            </select>
          </label>
        </div>

        {!noSalary ? (
          <div className="row">
            <label>Min salary<input type="number" min="0" value={f.minimum_salary} onChange={set('minimum_salary')} /></label>
            <label>Max salary<input type="number" min="0" value={f.maximum_salary} onChange={set('maximum_salary')} /></label>
            <label>Currency
              <select value={f.currency_id} onChange={set('currency_id')}>
                {lk.currencies.map((c) => <option key={c.currency_id} value={c.currency_id}>{c.currency_code}</option>)}
              </select>
            </label>
          </div>
        ) : <p className="muted small">Internships and volunteering roles carry no salary on the posting; pay is set in the details below.</p>}

        {isIntern && (
          <fieldset>
            <legend>Internship details</legend>
            <div className="row">
              <label>Duration (weeks)<input type="number" min="1" value={intern.duration_weeks} onChange={(e) => setIntern({ ...intern, duration_weeks: e.target.value })} /></label>
              <label className="check"><input type="checkbox" checked={intern.is_paid} onChange={(e) => setIntern({ ...intern, is_paid: e.target.checked })} /> Paid</label>
            </div>
            {intern.is_paid && (
              <div className="row">
                <label>Monthly stipend<input type="number" min="1" value={intern.monthly_stipend} onChange={(e) => setIntern({ ...intern, monthly_stipend: e.target.value })} /></label>
                <label>Currency
                  <select value={intern.stipend_currency_id} onChange={(e) => setIntern({ ...intern, stipend_currency_id: e.target.value })}>
                    <option value="">Select…</option>
                    {lk.currencies.map((c) => <option key={c.currency_id} value={c.currency_id}>{c.currency_code}</option>)}
                  </select>
                </label>
              </div>
            )}
            <label className="check"><input type="checkbox" checked={intern.academic_credit_available} onChange={(e) => setIntern({ ...intern, academic_credit_available: e.target.checked })} /> Academic credit available</label>
            <label className="check"><input type="checkbox" checked={intern.requires_university_enrollment} onChange={(e) => setIntern({ ...intern, requires_university_enrollment: e.target.checked })} /> Requires university enrolment</label>
            <label className="check"><input type="checkbox" checked={intern.may_convert_to_full_time} onChange={(e) => setIntern({ ...intern, may_convert_to_full_time: e.target.checked })} /> May convert to full-time</label>
          </fieldset>
        )}
        {isVol && (
          <fieldset>
            <legend>Volunteering details</legend>
            <label>Cause area<input value={vol.cause_area} onChange={(e) => setVol({ ...vol, cause_area: e.target.value })} /></label>
            <div className="row">
              <label>Hours per week<input type="number" min="1" max="80" value={vol.hours_per_week} onChange={(e) => setVol({ ...vol, hours_per_week: e.target.value })} /></label>
              <label>Duration (weeks)<input type="number" min="1" value={vol.duration_weeks} onChange={(e) => setVol({ ...vol, duration_weeks: e.target.value })} /></label>
            </div>
            <label className="check"><input type="checkbox" checked={vol.expenses_covered} onChange={(e) => setVol({ ...vol, expenses_covered: e.target.checked })} /> Expenses covered</label>
            <label className="check"><input type="checkbox" checked={vol.provides_certificate} onChange={(e) => setVol({ ...vol, provides_certificate: e.target.checked })} /> Certificate provided</label>
          </fieldset>
        )}

        <div className="row">
          <label>Openings<input type="number" min="1" value={f.number_of_openings} onChange={set('number_of_openings')} /></label>
          <label>Application deadline<input type="date" value={f.deadline} onChange={set('deadline')} /></label>
        </div>

        <fieldset>
          <legend>Skills</legend>
          <div className="tags">
            {skills.map((s) => (
              <span key={s.skill_id} className={`tag ${s.is_required ? 'tag-req' : ''}`}>
                {skillName(s.skill_id)}
                <button type="button" className="tag-btn" title="Toggle required" onClick={() => setSkills(skills.map((x) => x.skill_id === s.skill_id ? { ...x, is_required: !x.is_required } : x))}>{s.is_required ? 'required' : 'optional'}</button>
                <button type="button" className="tag-btn" onClick={() => setSkills(skills.filter((x) => x.skill_id !== s.skill_id))}>×</button>
              </span>
            ))}
          </div>
          <div className="inline">
            <select value={skillPick} onChange={(e) => setSkillPick(e.target.value)}>
              <option value="">Add a skill…</option>
              {lk.skills.filter((s) => !skills.some((x) => x.skill_id === s.skill_id)).map((s) => <option key={s.skill_id} value={s.skill_id}>{s.skill_name}</option>)}
            </select>
            <button type="button" className="btn btn-outline" disabled={!skillPick} onClick={() => { setSkills([...skills, { skill_id: Number(skillPick), is_required: true }]); setSkillPick(''); }}>Add</button>
          </div>
        </fieldset>

        <fieldset>
          <legend>Locations</legend>
          <div className="tags">
            {cities.map((id) => <span key={id} className="tag">{cityLabel(id)}<button type="button" className="tag-btn" onClick={() => setCities(cities.filter((x) => x !== id))}>×</button></span>)}
          </div>
          <div className="inline">
            <select value={cityPick} onChange={(e) => setCityPick(e.target.value)}>
              <option value="">Add a city…</option>
              {lk.cities.filter((c) => !cities.includes(c.city_id)).map((c) => <option key={c.city_id} value={c.city_id}>{c.city_name}, {c.country_name}</option>)}
            </select>
            <button type="button" className="btn btn-outline" disabled={!cityPick} onClick={() => { setCities([...cities, Number(cityPick)]); setCityPick(''); }}>Add</button>
          </div>
        </fieldset>

        <fieldset>
          <legend>Benefits</legend>
          <div className="checks">
            {lk.benefits.map((b) => (
              <label key={b.benefit_id} className="check">
                <input type="checkbox" checked={benefits.includes(b.benefit_id)} onChange={(e) => setBenefits(e.target.checked ? [...benefits, b.benefit_id] : benefits.filter((x) => x !== b.benefit_id))} /> {b.benefit_name}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>Requirements</legend>
          <p className="muted small">Education, certificates, legal conditions and other requirements that are not skills.</p>
          {requirements.map((q, i) => (
            <div key={i} className="q-row">
              <input placeholder="e.g. Bachelor's degree in Computer Science" value={q.requirement_text} onChange={(e) => setRequirements(requirements.map((x, j) => j === i ? { ...x, requirement_text: e.target.value } : x))} />
              <select value={q.requirement_type} onChange={(e) => setRequirements(requirements.map((x, j) => j === i ? { ...x, requirement_type: e.target.value } : x))}>
                {['EDUCATION', 'EXPERIENCE', 'CERTIFICATION', 'LEGAL', 'OTHER'].map((t) => <option key={t} value={t}>{t[0] + t.slice(1).toLowerCase()}</option>)}
              </select>
              <label className="check"><input type="checkbox" checked={q.is_mandatory} onChange={(e) => setRequirements(requirements.map((x, j) => j === i ? { ...x, is_mandatory: e.target.checked } : x))} /> Mandatory</label>
              <button type="button" className="tag-btn" onClick={() => setRequirements(requirements.filter((_, j) => j !== i))}>×</button>
            </div>
          ))}
          <button type="button" className="btn btn-outline" onClick={() => setRequirements([...requirements, { requirement_text: '', requirement_type: 'EDUCATION', is_mandatory: true }])}>+ Add requirement</button>
        </fieldset>

        <fieldset>
          <legend>Screening questions</legend>
          {questions.map((q, i) => (
            <div key={i} className="q-row">
              <input placeholder="Question" value={q.question_text} onChange={(e) => setQuestions(questions.map((x, j) => j === i ? { ...x, question_text: e.target.value } : x))} />
              <select value={q.question_type} onChange={(e) => setQuestions(questions.map((x, j) => j === i ? { ...x, question_type: e.target.value } : x))}>
                <option value="TEXT">Text</option><option value="YES_NO">Yes / No</option><option value="NUMBER">Number</option>
              </select>
              <label className="check"><input type="checkbox" checked={q.is_required} onChange={(e) => setQuestions(questions.map((x, j) => j === i ? { ...x, is_required: e.target.checked } : x))} /> Required</label>
              <button type="button" className="btn btn-outline" onClick={() => setQuestions(questions.filter((_, j) => j !== i))}>Remove</button>
            </div>
          ))}
          <button type="button" className="btn btn-outline" onClick={() => setQuestions([...questions, { question_text: '', question_type: 'TEXT', is_required: true }])}>+ Add question</button>
        </fieldset>

        {error && <p className="error">{error}</p>}
        <div className="inline">
          <button type="button" className="btn" disabled={busy} onClick={() => submit(true)}>{busy ? 'Saving…' : 'Publish job'}</button>
          <button type="button" className="btn btn-outline" disabled={busy} onClick={() => submit(false)}>Save as draft</button>
        </div>
      </form>
    </div>
  );
}
