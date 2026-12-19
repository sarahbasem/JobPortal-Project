// Daily job-match emails.
// For every ACTIVE job seeker: score all open jobs with the same rules-v1 engine the site uses (src/routes/matching.js),
// take the best matches they have not applied to yet, and email them. Each send is logged in the Notifications table,
// which also stops the same person from getting two emails on the same day.
//
// Usage (run from backend/backend):
//   npm run daily-emails:dry          build the emails as HTML files in scripts/out/, send nothing
//   npm run daily-emails              send now to every eligible seeker
//   npm run daily-emails:schedule     stay running and send every day at 08:00 (Africa/Cairo)
// Options:  --to=you@mail.com   send every email to this address instead (test mode, nothing is logged)
//           --limit=3           only the first 3 seekers
//           --top=5             matches per email (default 5)      --min=50   minimum overall score (default 50)
//           --force             ignore the "already sent today" check
// Fake demo addresses (anything @...example.com) cannot receive mail, so their email is redirected to FALLBACK_RECIPIENT (set it in .env),
// with the real address shown in the subject. Seekers with a real address get their own email.
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');
const { query, pool } = require('../src/db');
const { scoreJob } = require('../src/routes/matching');

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, '').split('=');
  return [k, v === undefined ? true : v];
}));
const DRY = !!args['dry-run'];
const TITLE = 'Your daily job matches';
const APP_URL = (process.env.APP_URL || 'http://localhost:5173').replace(/\/$/, '');
const TOP_N = parseInt(args.top || process.env.TOP_N, 10) || 5;
const MIN_SCORE = Number(args.min ?? process.env.MIN_SCORE ?? 50);
const CRON_EXPR = process.env.DAILY_EMAIL_CRON || '0 8 * * *';
const CRON_TZ = process.env.DAILY_EMAIL_TZ || 'Africa/Cairo';
const FALLBACK = process.env.FALLBACK_RECIPIENT || '';
const FAKE_ADDRESS = /@([a-z0-9-]+\.)*example\.(com|org|net)$/i;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const label = (s) => (s ? String(s).replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) : '');
const groupBy = (rows, key) => rows.reduce((m, r) => (m.get(r[key]) ? m.get(r[key]).push(r) : m.set(r[key], [r]), m), new Map());

function render(user, matches) {
  const rows = matches.map((m) => `
    <tr><td style="padding:14px 0;border-bottom:1px solid #e5e7eb">
      <div style="font-size:16px;font-weight:600"><a href="${APP_URL}/jobs/${m.job_id}" style="color:#1d4ed8;text-decoration:none">${esc(m.job_title)}</a></div>
      <div style="color:#4b5563;font-size:14px;margin-top:2px">${esc(m.company_name)}${m.work_mode ? ' &middot; ' + esc(label(m.work_mode)) : ''}</div>
      <div style="margin-top:6px;font-size:13px">
        <span style="background:#dcfce7;color:#166534;padding:2px 8px;border-radius:10px;font-weight:600">${Math.round(m.overall)}% match</span>
        <span style="color:#6b7280">&nbsp;Skills ${Math.round(m.skills)}% &middot; Experience ${Math.round(m.experience)}% &middot; Location ${Math.round(m.location)}%</span>
      </div>
      ${m.missing.length ? `<div style="margin-top:6px;font-size:13px;color:#92400e">Required skills you could add: ${esc(m.missing.join(', '))}</div>` : ''}
    </td></tr>`).join('');
  const html = `<!doctype html><html><body style="margin:0;background:#f3f4f6;font-family:Segoe UI,Arial,sans-serif;color:#111827">
  <div style="max-width:600px;margin:0 auto;padding:24px">
    <div style="background:#fff;border-radius:10px;padding:24px">
      <h2 style="margin:0 0 4px">Good morning, ${esc(user.first_name)}</h2>
      <p style="margin:0 0 12px;color:#4b5563">Here are your top ${matches.length} open job${matches.length > 1 ? 's' : ''} today, based on your profile.</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0">${rows}</table>
      <p style="margin:20px 0 0"><a href="${APP_URL}/matches" style="background:#1d4ed8;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:600">See all my matches</a></p>
    </div>
    <p style="color:#9ca3af;font-size:12px;text-align:center;margin-top:12px">JobPortal &middot; sent daily at 8:00</p>
  </div></body></html>`;
  const text = [`Good morning, ${user.first_name}`, '', `Your top ${matches.length} open jobs today:`, '',
    ...matches.map((m, i) => `${i + 1}. ${m.job_title} - ${m.company_name} (${Math.round(m.overall)}% match)\n   ${APP_URL}/jobs/${m.job_id}` +
      (m.missing.length ? `\n   Skills you could add: ${m.missing.join(', ')}` : '')),
    '', `All matches: ${APP_URL}/matches`].join('\n');
  return { html, text };
}

function makeTransport() {
  if (DRY) return null;
  if (!process.env.SMTP_HOST) throw new Error('SMTP_HOST is not set in .env (or run with --dry-run to preview without sending)');
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE).toLowerCase() === 'true',
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
}

async function run() {
  const started = new Date();
  console.log(`[${started.toISOString()}] daily match emails ${DRY ? '(dry run)' : ''}`);
  const transport = makeTransport();
  if (transport) await transport.verify();

  const [seekers, jobs, jskills, allSkills, prefs, applied, sentToday] = await Promise.all([
    query(`SELECT s.seeker_id, s.years_of_experience, u.user_id, u.first_name, u.email
             FROM Job_Seekers s JOIN Users u ON u.user_id = s.user_id WHERE u.account_status = 'ACTIVE' ORDER BY s.seeker_id`),
    query(`SELECT j.job_id, j.job_title, j.work_mode, j.minimum_experience_years, j.maximum_experience_years,
                  el.minimum_years AS level_min, el.maximum_years AS level_max, c.company_name
             FROM Job_Postings j JOIN Companies c ON c.company_id = j.company_id
             LEFT JOIN Experience_Levels el ON el.experience_level_id = j.experience_level_id
            WHERE j.publication_status = 'PUBLISHED' AND (j.application_deadline IS NULL OR j.application_deadline > NOW())`),
    query(`SELECT js.job_id, js.skill_id, s.skill_name, js.is_required, js.minimum_proficiency, js.importance_weight
             FROM Job_Skills js JOIN Skills s ON s.skill_id = js.skill_id JOIN Job_Postings j ON j.job_id = js.job_id
            WHERE j.publication_status = 'PUBLISHED'`),
    query('SELECT seeker_id, skill_id, proficiency_level FROM Seeker_Skills'),
    query('SELECT seeker_id, work_mode, willing_to_relocate FROM Job_Preferences'),
    query('SELECT seeker_id, job_id FROM Applications'),
    query('SELECT DISTINCT user_id FROM Notifications WHERE notification_title = ? AND DATE(created_at) = CURDATE()', [TITLE]),
  ]);
  console.log(`${seekers.length} active seekers, ${jobs.length} open jobs`);

  const skillsByJob = groupBy(jskills, 'job_id');
  const skillsBySeeker = groupBy(allSkills, 'seeker_id');
  const prefBySeeker = new Map(prefs.map((p) => [p.seeker_id, p]));
  const appliedBySeeker = groupBy(applied, 'seeker_id');
  const already = new Set(sentToday.map((r) => r.user_id));

  const outDir = path.join(__dirname, 'out');
  if (DRY) fs.mkdirSync(outDir, { recursive: true });
  const stats = { sent: 0, failed: 0, skipped: 0 };
  let list = seekers;
  if (args.limit) list = list.slice(0, parseInt(args.limit, 10));

  for (const sk of list) {
    const mySkills = new Map((skillsBySeeker.get(sk.seeker_id) || []).map((s) => [s.skill_id, s.proficiency_level]));
    const appliedIds = new Set((appliedBySeeker.get(sk.seeker_id) || []).map((a) => a.job_id));
    const scored = jobs.map((j) => {
      const js = skillsByJob.get(j.job_id) || [];
      const sc = scoreJob(j, js, sk, mySkills, prefBySeeker.get(sk.seeker_id));
      return { ...j, ...sc, missing: js.filter((s) => s.is_required && !mySkills.has(s.skill_id)).map((s) => s.skill_name) };
    });

    // keep the Match_Scores table in sync with what we just computed, so the website shows the same numbers
    if (!DRY && scored.length) {
      await query(
        `INSERT INTO Match_Scores (seeker_id, job_id, skills_score, experience_score, location_score, overall_score, algorithm_version) VALUES ?
         ON DUPLICATE KEY UPDATE skills_score = VALUES(skills_score), experience_score = VALUES(experience_score), location_score = VALUES(location_score),
           overall_score = VALUES(overall_score), algorithm_version = VALUES(algorithm_version), calculated_at = NOW()`,
        [scored.map((m) => [sk.seeker_id, m.job_id, m.skills, m.experience, m.location, m.overall, 'rules-v1'])]);
    }

    const matches = scored.filter((m) => !appliedIds.has(m.job_id) && m.overall >= MIN_SCORE)
      .sort((a, b) => b.overall - a.overall || a.job_id - b.job_id).slice(0, TOP_N);
    if (!matches.length) { stats.skipped++; console.log(`  skip  ${sk.email} (no matches >= ${MIN_SCORE})`); continue; }
    if (!args.to && !args.force && already.has(sk.user_id)) { stats.skipped++; console.log(`  skip  ${sk.email} (already sent today)`); continue; }

    const { html, text } = render(sk, matches);
    if (DRY) {
      fs.writeFileSync(path.join(outDir, `email-${sk.seeker_id}.html`), html);
      console.log(`  built ${sk.email}: ${matches.length} matches -> scripts/out/email-${sk.seeker_id}.html`);
      stats.sent++;
      continue;
    }
    let to = sk.email;
    let redirected = false;
    if (args.to && args.to !== true) { to = args.to; redirected = true; }
    else if (FAKE_ADDRESS.test(sk.email)) {
      if (!FALLBACK) { stats.skipped++; console.log(`  skip  ${sk.email} (fake address and FALLBACK_RECIPIENT is not set)`); continue; }
      to = FALLBACK; redirected = true;
    }
    let status = 'SENT';
    try {
      await transport.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject: `${redirected ? `[for ${sk.email}] ` : ''}${matches.length} job matches for you today`, text, html });
      stats.sent++; console.log(`  sent  ${to}: ${matches.length} matches`);
    } catch (e) {
      status = 'FAILED'; stats.failed++; console.error(`  FAIL  ${to}: ${e.message}`);
    }
    if (!args.to) {
      await query(`INSERT INTO Notifications (user_id, notification_title, notification_body, notification_type, delivery_status) VALUES (?,?,?,?,?)`,
        [sk.user_id, TITLE, matches.map((m) => `${m.job_title} - ${m.company_name} (${Math.round(m.overall)}%)`).join('\n'), 'SYSTEM', status]);
    }
  }
  console.log(`done in ${((Date.now() - started) / 1000).toFixed(1)}s: ${stats.sent} ${DRY ? 'built' : 'sent'}, ${stats.failed} failed, ${stats.skipped} skipped`);
  return stats;
}

(async () => {
  if (args.schedule) {
    const cron = require('node-cron');
    cron.schedule(CRON_EXPR, () => run().catch((e) => console.error('run failed:', e.message)), { timezone: CRON_TZ });
    console.log(`Scheduled "${CRON_EXPR}" (${CRON_TZ}). Leave this window open. Ctrl+C to stop.`);
    return; // keep the process (and DB pool) alive
  }
  const stats = await run();
  await pool.end();
  if (stats.failed) process.exit(2);
})().catch((e) => { console.error(e.message); process.exit(1); });