// Matching, recruiter page, application documents, job requirements. Run: npm run test:extras
require('dotenv').config();
const assert = require('node:assert/strict');
const app = require('../src/app');
const { pool, query } = require('../src/db');
const { scoreJob } = require('../src/routes/matching');
const PW = 'Password123!';
(async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const call = async (m, p, token, body) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }); let d = null; try { d = await r.json(); } catch {} return { s: r.status, d }; };
  const ok = (n, c, x = '') => { assert.ok(c, 'FAILED ' + n + ' ' + x); console.log('  ok ', n); };
  const login = async (email) => (await call('POST', '/api/auth/login', null, { email, password: PW })).d.token;
  const S = await login('aya.mahmoud@mail.example.com'), D = await login('dina.mansour@nilestack.example.com'), B = await login('bassem.lotfy@nilestack.example.com');

  // scoring rules (pure function)
  const seeker = { years_of_experience: 4 }; const skills = new Map([[1, 'ADVANCED'], [2, 'BEGINNER']]);
  const job = { work_mode: 'ONSITE', minimum_experience_years: 4, maximum_experience_years: 8 };
  let sc = scoreJob(job, [{ skill_id: 1, is_required: 1, minimum_proficiency: 'INTERMEDIATE', importance_weight: 3 }], seeker, skills, null);
  ok('score: all skills, enough experience, onsite', sc.skills === 100 && sc.experience === 100 && sc.location === 40 && sc.overall === 91, JSON.stringify(sc));
  sc = scoreJob(job, [{ skill_id: 2, is_required: 1, minimum_proficiency: 'ADVANCED', importance_weight: 1 }, { skill_id: 9, is_required: 0, minimum_proficiency: null, importance_weight: 1 }], seeker, skills, null);
  ok('score: low proficiency counts half, missing skill counts zero', sc.skills === 33.33, JSON.stringify(sc));
  sc = scoreJob({ work_mode: 'REMOTE', minimum_experience_years: 10 }, [], { years_of_experience: 5 }, skills, null);
  ok('score: no skills -> 50, half the experience, remote -> 100', sc.skills === 50 && sc.experience === 50 && sc.location === 100, JSON.stringify(sc));
  sc = scoreJob({ work_mode: 'HYBRID' }, [], { years_of_experience: 0 }, skills, { work_mode: 'HYBRID', willing_to_relocate: 0 });
  ok('score: preferred work mode -> 80, no experience requirement -> 80', sc.location === 80 && sc.experience === 80, JSON.stringify(sc));

  let r = await call('POST', '/api/matching/refresh', D); ok('employer cannot use matching -> 403', r.s === 403);
  r = await call('POST', '/api/matching/refresh', S); ok('refresh scores', r.s === 200 && r.d.jobs > 5 && r.d.algorithm === 'rules-v1', JSON.stringify(r.d));
  const [{ n: published }] = await query("SELECT COUNT(*) n FROM Job_Postings WHERE publication_status='PUBLISHED'");
  const [seekerRow] = await query("SELECT js.seeker_id FROM Job_Seekers js JOIN Users u ON u.user_id=js.user_id WHERE u.email='aya.mahmoud@mail.example.com'");
  const [{ n: stored }] = await query("SELECT COUNT(*) n FROM Match_Scores ms JOIN Job_Postings j ON j.job_id=ms.job_id WHERE ms.seeker_id=? AND j.publication_status='PUBLISHED' AND ms.algorithm_version='rules-v1'", [seekerRow.seeker_id]);
  ok('one score per published job', stored === published, `${stored} vs ${published}`);
  r = await call('POST', '/api/matching/refresh', S); const [{ n: again }] = await query('SELECT COUNT(*) n FROM Match_Scores WHERE seeker_id=?', [seekerRow.seeker_id]); ok('refresh again updates instead of duplicating', r.s === 200 && again === (await query('SELECT COUNT(*) n FROM Match_Scores WHERE seeker_id=?', [seekerRow.seeker_id]))[0].n);
  r = await call('GET', '/api/matching/mine?limit=5', S);
  ok('best matches are sorted and complete', r.s === 200 && r.d.length >= 1 && r.d.length <= 5 && r.d.every((m, i) => i === 0 || r.d[i - 1].overall_score >= m.overall_score) && r.d.every((m) => Array.isArray(m.missing_skills) && m.job_title && m.company_name));

  // recruiter page
  r = await call('GET', '/api/recruiter/me', B); ok('recruiter profile and clients', r.s === 200 && r.d.recruiter.recruiter_type && r.d.clients.length >= 1 && 'authorised' in r.d.clients[0], JSON.stringify(r.d).slice(0, 160));
  r = await call('GET', '/api/recruiter/me', S); ok('non-recruiter -> 404', r.s === 404);

  // job requirements
  const co = (await call('GET', '/api/company/mine', D)).d[0];
  r = await call('POST', '/api/jobs', D, { company_id: co.company_id, category_id: 1, job_type_id: 1, job_title: 'Requirements test', job_description: 'x', work_mode: 'REMOTE',
    requirements: [{ requirement_text: "Bachelor's degree in CS", requirement_type: 'EDUCATION', is_mandatory: true }, { requirement_text: 'Driving licence', requirement_type: 'LEGAL', is_mandatory: false }, { requirement_text: '  ' }] });
  ok('post a job with requirements', r.s === 201, JSON.stringify(r.d)); const jid = r.d.job_id;
  r = await call('GET', `/api/jobs/${jid}`, D); ok('requirements are stored and shown', r.d.requirements.length === 2 && r.d.requirements.some((q) => q.requirement_type === 'LEGAL' && !q.is_mandatory));
  r = await call('PATCH', `/api/jobs/${jid}/status`, D, { publication_status: 'PUBLISHED' }); ok('publish it', r.s === 200, JSON.stringify(r.d));

  // application documents
  const fresh = await call('POST', '/api/applications', S, { job_id: jid });
  ok('apply to it', fresh.s === 201, JSON.stringify(fresh.d)); const aid = fresh.d.application_id;
  r = await call('POST', `/api/applications/${aid}/documents`, S, { document_type: 'PORTFOLIO', file_name: 'portfolio.pdf' }); ok('document needs a link -> 400', r.s === 400);
  r = await call('POST', `/api/applications/${aid}/documents`, S, { document_type: 'SELFIE', file_name: 'x', file_url: 'https://x.example/x' }); ok('invalid document type -> 400', r.s === 400, r.s);
  r = await call('POST', `/api/applications/${aid}/documents`, D, { document_type: 'PORTFOLIO', file_name: 'x', file_url: 'https://x.example/x' }); ok('employer cannot add candidate documents -> 403', r.s === 403);
  r = await call('POST', `/api/applications/${aid}/documents`, S, { document_type: 'PORTFOLIO', file_name: 'portfolio.pdf', file_url: 'https://x.example/portfolio.pdf' }); ok('candidate adds a document', r.s === 201); const did = r.d.application_document_id;
  r = await call('GET', `/api/applications/${aid}`, D); ok('the employer sees the document', r.d.documents.length === 1 && r.d.documents[0].file_name === 'portfolio.pdf');
  r = await call('DELETE', `/api/applications/${aid}/documents/${did}`, D); ok("employer cannot delete it -> 403", r.s === 403);
  r = await call('DELETE', `/api/applications/${aid}/documents/${did}`, S); ok('candidate deletes it', r.s === 200);
  r = await call('POST', `/api/applications/${aid}/withdraw`, S); ok('withdraw the application', r.s === 200, JSON.stringify(r.d));
  r = await call('POST', `/api/applications/${aid}/documents`, S, { document_type: 'PORTFOLIO', file_name: 'x', file_url: 'https://x.example/x' }); ok('no documents on a closed application -> 422', r.s === 422, r.s);
  console.log('ALL PASSED'); server.close(); await pool.end();
})().catch((e) => { console.error(e.message); process.exit(1); });
