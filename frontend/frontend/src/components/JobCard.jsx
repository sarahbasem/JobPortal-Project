import { Link } from 'react-router-dom';
import { salaryRange, timeAgo, cap } from '../format.js';

export default function JobCard({ job }) {
  const salary = salaryRange(job);
  return (
    <Link to={`/jobs/${job.job_id}`} className="card job-card">
      <h3>{job.job_title}</h3>
      <p className="company">{job.company_name}</p>
      <p className="muted">
        {job.job_type} · {cap(job.work_mode)}{job.locations ? ` · ${job.locations}` : ''}
      </p>
      {salary && <p className="salary">{salary}</p>}
      <p className="muted small">Posted {timeAgo(job.posted_at)}</p>
    </Link>
  );
}
