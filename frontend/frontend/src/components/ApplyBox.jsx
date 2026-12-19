import { useEffect, useState } from 'react';
import { api } from '../api.js';

/** Application form: choose a résumé, optional cover letter, and answer the job's screening questions. */
export default function ApplyBox({ job, onApplied }) {
  const [resumes, setResumes] = useState([]);
  const [resumeId, setResumeId] = useState('');
  const [cover, setCover] = useState('');
  const [answers, setAnswers] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/profile').then((p) => {
      setResumes(p.resumes);
      const def = p.resumes.find((r) => r.is_default) || p.resumes[0];
      if (def) setResumeId(String(def.resume_id));
    }).catch(() => {});
  }, []);

  async function submit(e) {
    e.preventDefault();
    setError('');
    const missing = job.questions.find((q) => q.is_required && !String(answers[q.question_id] ?? '').trim());
    if (missing) return setError(`Please answer: "${missing.question_text}"`);
    setBusy(true);
    try {
      await api('/applications', {
        method: 'POST',
        body: {
          job_id: job.job_id,
          resume_id: resumeId ? Number(resumeId) : null,
          cover_letter: cover.trim() || null,
          answers: job.questions
            .filter((q) => String(answers[q.question_id] ?? '').trim() !== '')
            .map((q) => ({ question_id: q.question_id, answer: String(answers[q.question_id]) })),
        },
      });
      onApplied();
    } catch (err) {
      setError(err.status === 409 ? 'You have already applied for this job.' : err.message);
    } finally {
      setBusy(false);
    }
  }

  const setAnswer = (id) => (e) => setAnswers({ ...answers, [id]: e.target.value });

  return (
    <form className="card apply" onSubmit={submit}>
      <h3>Apply for this job</h3>
      <label>Résumé
        <select value={resumeId} onChange={(e) => setResumeId(e.target.value)}>
          <option value="">No résumé</option>
          {resumes.map((r) => (
            <option key={r.resume_id} value={r.resume_id}>{r.file_name}{r.is_default ? ' (default)' : ''}</option>
          ))}
        </select>
      </label>
      <label>Cover letter (optional)
        <textarea rows="4" value={cover} onChange={(e) => setCover(e.target.value)} />
      </label>
      {job.questions.map((q) => (
        <label key={q.question_id}>
          {q.question_text}{q.is_required ? ' *' : ''}
          {q.question_type === 'YES_NO' ? (
            <select value={answers[q.question_id] ?? ''} onChange={setAnswer(q.question_id)}>
              <option value="">Select…</option>
              <option>Yes</option>
              <option>No</option>
            </select>
          ) : q.question_type === 'NUMBER' ? (
            <input type="number" value={answers[q.question_id] ?? ''} onChange={setAnswer(q.question_id)} />
          ) : (
            <textarea rows="3" value={answers[q.question_id] ?? ''} onChange={setAnswer(q.question_id)} />
          )}
        </label>
      ))}
      {error && <p className="error">{error}</p>}
      <button className="btn btn-block" disabled={busy}>{busy ? 'Submitting…' : 'Submit application'}</button>
    </form>
  );
}
