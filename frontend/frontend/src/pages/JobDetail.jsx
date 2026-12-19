import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import ApplyBox from '../components/ApplyBox.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { salaryRange, shortDate, num, cap } from '../format.js';

const yes = (v) => (v ? 'Yes' : 'No');

export default function JobDetail() {
  const { id } = useParams();
  const { user, isSeeker, isEmployer } = useAuth();
  const [job, setJob] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    api(`/jobs/${id}`).then((j) => { setJob(j); setError(''); }).catch((e) => setError(e.message));
  }, [id]);
  // reload when the job id or the signed-in user changes (the API adds seeker-specific fields)
  useEffect(() => { load(); }, [load, user?.id]);

  async function toggleSave() {
    setSaving(true);
    try {
      await api(`/saved/${job.job_id}`, { method: job.saved ? 'DELETE' : 'POST' });
      setJob({ ...job, saved: !job.saved });
    } finally { setSaving(false); }
  }

  if (error) return <p className="error">{error}</p>;
  if (!job) return <p className="muted">Loading…</p>;

  const salary = salaryRange(job);
  const isOpen = job.publication_status === 'PUBLISHED' && (!job.application_deadline || new Date(job.application_deadline) >= new Date());
  const manages = user && user.companyIds.includes(job.company_id);

  return (
    <div className="detail">
      <div className="detail-main">
        <Link to="/jobs" className="muted">← Back to jobs</Link>
        <h1>{job.job_title}</h1>
        <p className="company big">{job.company_name}</p>
        <div className="tags">
          <span className="tag">{job.job_type}</span>
          <span className="tag">{cap(job.work_mode)}</span>
          <span className="tag">{job.category_name}</span>
          {job.experience_level && <span className="tag">{job.experience_level}</span>}
          {!isOpen && <span className="tag tag-warn">{job.publication_status === 'PUBLISHED' ? 'Deadline passed' : job.publication_status}</span>}
        </div>
        {salary && <p className="salary big">{salary}</p>}

        <h3>About the role</h3>
        <p className="prewrap">{job.job_description}</p>

        {job.internship && (
          <div className="card info">
            <h3>Internship details</h3>
            <p>{job.internship.duration_weeks} weeks · {job.internship.is_paid ? `Paid: ${job.internship.stipend_currency} ${num(job.internship.monthly_stipend)} / month` : 'Unpaid'}</p>
            <p className="muted">Academic credit: {yes(job.internship.academic_credit_available)} · University enrolment required: {yes(job.internship.requires_university_enrollment)} · May convert to full-time: {yes(job.internship.may_convert_to_full_time)}</p>
          </div>
        )}
        {job.volunteer && (
          <div className="card info">
            <h3>Volunteering details</h3>
            <p>{job.volunteer.cause_area} · {job.volunteer.hours_per_week} h/week · {job.volunteer.duration_weeks} weeks</p>
            <p className="muted">Expenses covered: {yes(job.volunteer.expenses_covered)} · Certificate provided: {yes(job.volunteer.provides_certificate)}</p>
          </div>
        )}

        {job.skills.length > 0 && (
          <>
            <h3>Skills</h3>
            <div className="tags">
              {job.skills.map((s) => (
                <span key={s.skill_id} className={`tag ${s.is_required ? 'tag-req' : ''}`} title={s.is_required ? 'Required' : 'Nice to have'}>
                  {s.skill_name}{s.minimum_proficiency ? ` · ${cap(s.minimum_proficiency)}` : ''}
                </span>
              ))}
            </div>
            <p className="muted small">Highlighted skills are required.</p>
          </>
        )}
        {job.requirements.length > 0 && (
          <>
            <h3>Requirements</h3>
            <ul>
              {job.requirements.map((r, i) => <li key={i}>{r.requirement_text}{!r.is_mandatory && <span className="muted"> (preferred)</span>}</li>)}
            </ul>
          </>
        )}
        {job.benefits.length > 0 && (
          <>
            <h3>Benefits</h3>
            <div className="tags">{job.benefits.map((b, i) => <span key={i} className="tag">{b.benefit_name}</span>)}</div>
          </>
        )}
        {job.locations.length > 0 && (
          <>
            <h3>Location</h3>
            <ul>{job.locations.map((l, i) => <li key={i}>{l.city_name}, {l.country_name} · {cap(l.location_type)}{l.address_text ? ` · ${l.address_text}` : ''}</li>)}</ul>
          </>
        )}
        <h3>About {job.company_name}</h3>
        <p className="prewrap">{job.company_description || 'No company description yet.'}</p>
        {job.website_url && <p><a href={job.website_url} target="_blank" rel="noreferrer">{job.website_url}</a></p>}
      </div>

      <aside className="detail-side">
        <div className="card">
          <p><strong>{job.number_of_openings}</strong> opening{job.number_of_openings > 1 ? 's' : ''}</p>
          <p className="muted small">Posted {shortDate(job.posted_at)}</p>
          {job.application_deadline && <p className="muted small">Apply before {shortDate(job.application_deadline)}</p>}

          {!user && isOpen && <Link to="/login" state={{ from: `/jobs/${job.job_id}` }} className="btn btn-block">Log in to apply</Link>}
          {manages && <Link to={`/employer/jobs/${job.job_id}/applications`} className="btn btn-block">View applicants</Link>}
          {isSeeker && job.myApplication && (
            <div>
              <p className="muted small">Your application</p>
              <StatusBadge status={job.myApplication.status_name} />{' '}
              <Link to="/applications">View my applications</Link>
            </div>
          )}
          {isSeeker && (
            <button className="btn btn-outline btn-block" onClick={toggleSave} disabled={saving}>
              {job.saved ? '★ Saved' : '☆ Save job'}
            </button>
          )}
          {user && !isSeeker && !isEmployer && <p className="muted small">Only job seeker accounts can apply.</p>}
        </div>
        {isSeeker && isOpen && !job.myApplication && <ApplyBox job={job} onApplied={load} />}
      </aside>
    </div>
  );
}
