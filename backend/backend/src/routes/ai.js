const router = require('express').Router();
const { query } = require('../db');
const { optionalAuth } = require('../middleware/auth');
const { badRequest } = require('../utils/http');

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_MODEL = 'qwen/qwen3.8-27b';

function getConfig() {
  return {
    apiKey: (process.env.GROQ_API_KEY || '').trim(),
    model: (process.env.GROQ_MODEL || DEFAULT_MODEL).trim(),
  };
}

function getRoleMode(user) {
  if (!user) return 'guest';
  if (user.companyIds?.length) return 'employer';
  if (user.seekerId) return 'seeker';
  return 'guest';
}

function cleanReply(text) {
  return String(text || '')
    // Strip reasoning blocks from reasoning models
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    // Hard-strip all Unicode emojis and variation selectors
    .replace(/[\p{Extended_Pictographic}\uFE0E\uFE0F]/gu, '')
    // Strip raw Markdown bold/heading syntax so plain-text bubbles stay clean
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    // Collapse any double spaces left behind by removed emojis
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function buildToolDefinitions(user) {
  const tools = [
    {
      type: 'function',
      function: {
        name: 'search_open_jobs',
        description: 'Search currently open published jobs in the database using v_active_jobs, Skills, and Cities.',
        parameters: {
          type: 'object',
          properties: {
            keyword: { type: 'string', description: 'Optional keyword to match job title or company name' },
            work_mode: { type: 'string', enum: ['ONSITE', 'REMOTE', 'HYBRID'], description: 'Optional work mode filter' },
            skill: { type: 'string', description: 'Optional skill name (e.g. React, Python, SQL)' },
            category: { type: 'string', description: 'Optional category name (e.g. Software, Marketing)' },
            city: { type: 'string', description: 'Optional city name (e.g. Cairo, Alexandria)' },
            min_salary: { type: 'number', description: 'Optional minimum acceptable maximum_salary' },
            limit: { type: 'integer', description: 'Max rows to return (default 6, max 15)' },
          },
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'get_market_insights',
        description: 'Get platform-wide KPIs, top hiring categories with average salaries, or most in-demand skills from the Gold Views.',
        parameters: {
          type: 'object',
          properties: {
            topic: {
              type: 'string',
              enum: ['overview', 'categories', 'skills'],
              description: 'Which Gold View to query: overview, categories, or skills',
            },
            limit: { type: 'integer', description: 'Max rows for categories/skills (default 8, max 20)' },
          },
          required: ['topic'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'get_job_details',
        description: 'Get full details, required skills, locations, and benefits for a specific open job_id.',
        parameters: {
          type: 'object',
          properties: {
            job_id: { type: 'integer', description: 'The job_id to inspect' },
          },
          required: ['job_id'],
        },
      },
    },
  ];

  if (user?.seekerId) {
    tools.push(
      {
        type: 'function',
        function: {
          name: 'get_my_seeker_summary',
          description: 'Get the signed-in job seeker activity KPIs (from v_gold_seeker_activity) and their recent applications.',
          parameters: { type: 'object', properties: {} },
        },
      },
      {
        type: 'function',
        function: {
          name: 'get_my_saved_jobs',
          description: 'List the signed-in job seeker saved jobs.',
          parameters: { type: 'object', properties: {} },
        },
      },
    );
  }

  if (user?.companyIds?.length) {
    tools.push(
      {
        type: 'function',
        function: {
          name: 'get_my_company_hiring_summary',
          description: 'Get the signed-in employer company KPIs (v_gold_company_hiring_summary) and per-job funnel & conversion rates (v_gold_employer_job_performance).',
          parameters: { type: 'object', properties: {} },
        },
      },
      {
        type: 'function',
        function: {
          name: 'get_top_candidates_for_my_jobs',
          description: 'List applicants for the signed-in employer company jobs, sorted by match score, with optional job_id or status filter.',
          parameters: {
            type: 'object',
            properties: {
              job_id: { type: 'integer', description: 'Optional job_id belonging to the employer company' },
              status: { type: 'string', description: 'Optional status name (e.g. Submitted, Under Review, Shortlisted, Interview)' },
              only_active: { type: 'boolean', description: 'If true, exclude terminal statuses (Rejected, Withdrawn, Hired)' },
              limit: { type: 'integer', description: 'Max rows (default 10, max 20)' },
            },
          },
        },
      },
    );
  }

  return tools;
}

async function executeTool(name, rawArgs, user, collector) {
  const args = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};

  if (name === 'search_open_jobs') {
    const where = ['1 = 1'];
    const params = [];
    if (args.keyword) {
      where.push('(aj.job_title LIKE ? OR aj.company_name LIKE ?)');
      const like = `%${String(args.keyword).trim()}%`;
      params.push(like, like);
    }
    if (args.work_mode && ['ONSITE', 'REMOTE', 'HYBRID'].includes(String(args.work_mode).toUpperCase())) {
      where.push('aj.work_mode = ?');
      params.push(String(args.work_mode).toUpperCase());
    }
    if (args.category) {
      where.push('aj.category_name LIKE ?');
      params.push(`%${String(args.category).trim()}%`);
    }
    if (args.min_salary != null && Number.isFinite(Number(args.min_salary))) {
      where.push('aj.maximum_salary >= ?');
      params.push(Number(args.min_salary));
    }
    if (args.skill) {
      where.push(`EXISTS (
        SELECT 1 FROM Job_Skills js JOIN Skills s ON s.skill_id = js.skill_id
         WHERE js.job_id = aj.job_id AND s.skill_name LIKE ?
      )`);
      params.push(`%${String(args.skill).trim()}%`);
    }
    if (args.city) {
      where.push(`EXISTS (
        SELECT 1 FROM Job_Locations jl JOIN Cities c ON c.city_id = jl.city_id
         WHERE jl.job_id = aj.job_id AND c.city_name LIKE ?
      )`);
      params.push(`%${String(args.city).trim()}%`);
    }
    const limit = Math.min(15, Math.max(1, parseInt(args.limit, 10) || 6));
    const rows = await query(
      `SELECT aj.job_id, aj.job_title, aj.company_name, aj.category_name, aj.type_name AS job_type,
              aj.work_mode, aj.minimum_salary, aj.maximum_salary, aj.currency_code,
              aj.number_of_openings, aj.posted_at, aj.application_deadline,
              (SELECT GROUP_CONCAT(DISTINCT ci.city_name ORDER BY ci.city_name SEPARATOR ', ')
                 FROM Job_Locations jl JOIN Cities ci ON ci.city_id = jl.city_id
                WHERE jl.job_id = aj.job_id) AS locations
         FROM v_active_jobs aj
        WHERE ${where.join(' AND ')}
        ORDER BY aj.posted_at DESC, aj.job_id DESC
        LIMIT ?`,
      [...params, limit],
    );
    collector.views.add('v_active_jobs');
    for (const r of rows.slice(0, 5)) {
      collector.links.set(`/jobs/${r.job_id}`, {
        to: `/jobs/${r.job_id}`,
        label: `${r.job_title} — ${r.company_name}`,
      });
    }
    return { count: rows.length, jobs: rows };
  }

  if (name === 'get_market_insights') {
    const limit = Math.min(20, Math.max(1, parseInt(args.limit, 10) || 8));
    if (args.topic === 'categories') {
      collector.views.add('v_gold_category_demand');
      const rows = await query(
        `SELECT category_id, category_name, parent_category_name, open_jobs, open_positions,
                total_applications, avg_min_salary, avg_max_salary
           FROM v_gold_category_demand
          WHERE total_jobs > 0
          ORDER BY open_jobs DESC, total_applications DESC
          LIMIT ?`,
        [limit],
      );
      return { categories: rows };
    }
    if (args.topic === 'skills') {
      collector.views.add('v_gold_skill_demand');
      const rows = await query(
        `SELECT skill_id, skill_name, skill_category, open_job_count, required_job_count,
                seeker_count, supply_to_demand_ratio
           FROM v_gold_skill_demand
          ORDER BY open_job_count DESC, required_job_count DESC
          LIMIT ?`,
        [limit],
      );
      return { skills: rows };
    }
    collector.views.add('v_gold_platform_overview');
    const [overview] = await query('SELECT * FROM v_gold_platform_overview');
    return { overview: overview || null };
  }

  if (name === 'get_job_details') {
    const jobId = parseInt(args.job_id, 10);
    if (!Number.isInteger(jobId) || jobId <= 0) return { error: 'Invalid job_id' };
    const [job] = await query('SELECT * FROM v_active_jobs WHERE job_id = ?', [jobId]);
    if (!job) return { error: 'Open job not found' };
    const [skills, locations] = await Promise.all([
      query(
        `SELECT s.skill_name, js.is_required, js.importance_weight
           FROM Job_Skills js JOIN Skills s ON s.skill_id = js.skill_id
          WHERE js.job_id = ? ORDER BY js.is_required DESC, js.importance_weight DESC`,
        [jobId],
      ),
      query(
        `SELECT ci.city_name, co.country_name, jl.location_type
           FROM Job_Locations jl JOIN Cities ci ON ci.city_id = jl.city_id
           JOIN Countries co ON co.country_id = ci.country_id
          WHERE jl.job_id = ?`,
        [jobId],
      ),
    ]);
    collector.views.add('v_active_jobs');
    collector.links.set(`/jobs/${job.job_id}`, {
      to: `/jobs/${job.job_id}`,
      label: `${job.job_title} — ${job.company_name}`,
    });
    return { job, skills, locations };
  }

  if (name === 'get_my_seeker_summary') {
    if (!user?.seekerId) return { error: 'Seeker account required' };
    const [[summary], applications] = await Promise.all([
      query('SELECT * FROM v_gold_seeker_activity WHERE seeker_id = ?', [user.seekerId]),
      query(
        `SELECT a.application_id, a.job_id, j.job_title, c.company_name,
                s.status_name AS status, s.is_terminal, a.applied_at, ms.overall_score AS match_score
           FROM Applications a
           JOIN Job_Postings j ON j.job_id = a.job_id
           JOIN Companies c ON c.company_id = j.company_id
           JOIN Application_Statuses s ON s.status_id = a.current_status_id
           LEFT JOIN Match_Scores ms ON ms.seeker_id = a.seeker_id AND ms.job_id = a.job_id
          WHERE a.seeker_id = ?
          ORDER BY a.applied_at DESC
          LIMIT 10`,
        [user.seekerId],
      ),
    ]);
    collector.views.add('v_gold_seeker_activity');
    for (const a of applications.slice(0, 4)) {
      collector.links.set(`/jobs/${a.job_id}`, {
        to: `/jobs/${a.job_id}`,
        label: `${a.job_title} (${a.status})`,
      });
    }
    return { summary: summary || null, recent_applications: applications };
  }

  if (name === 'get_my_saved_jobs') {
    if (!user?.seekerId) return { error: 'Seeker account required' };
    const rows = await query(
      `SELECT sj.job_id, j.job_title, c.company_name, j.work_mode, j.publication_status,
              j.minimum_salary, j.maximum_salary, cur.currency_code, sj.saved_at
         FROM Saved_Jobs sj
         JOIN Job_Postings j ON j.job_id = sj.job_id
         JOIN Companies c ON c.company_id = j.company_id
         LEFT JOIN Currencies cur ON cur.currency_id = j.currency_id
        WHERE sj.seeker_id = ?
        ORDER BY sj.saved_at DESC
        LIMIT 10`,
      [user.seekerId],
    );
    collector.views.add('Saved_Jobs');
    for (const r of rows.slice(0, 4)) {
      collector.links.set(`/jobs/${r.job_id}`, {
        to: `/jobs/${r.job_id}`,
        label: `${r.job_title} — ${r.company_name}`,
      });
    }
    return { count: rows.length, saved_jobs: rows };
  }

  if (name === 'get_my_company_hiring_summary') {
    if (!user?.companyIds?.length) return { error: 'Employer account required' };
    const [companies, jobs] = await Promise.all([
      query(
        'SELECT * FROM v_gold_company_hiring_summary WHERE company_id IN (?) ORDER BY company_name',
        [user.companyIds],
      ),
      query(
        `SELECT job_id, company_name, job_title, publication_status, work_mode,
                total_views, total_applications, shortlisted_count, interview_count,
                offered_count, hired_count, view_to_apply_rate_pct, avg_match_score
           FROM v_gold_employer_job_performance
          WHERE company_id IN (?)
          ORDER BY total_applications DESC, total_views DESC
          LIMIT 15`,
        [user.companyIds],
      ),
    ]);
    collector.views.add('v_gold_company_hiring_summary');
    collector.views.add('v_gold_employer_job_performance');
    for (const j of jobs.slice(0, 4)) {
      collector.links.set(`/employer/jobs/${j.job_id}/applications`, {
        to: `/employer/jobs/${j.job_id}/applications`,
        label: `Applicants: ${j.job_title} (${j.total_applications})`,
      });
    }
    return { companies, jobs };
  }

  if (name === 'get_top_candidates_for_my_jobs') {
    if (!user?.companyIds?.length) return { error: 'Employer account required' };
    const where = ['j.company_id IN (?)'];
    const params = [user.companyIds];
    if (args.job_id) {
      where.push('a.job_id = ?');
      params.push(parseInt(args.job_id, 10));
    }
    if (args.status) {
      where.push('s.status_name LIKE ?');
      params.push(`%${String(args.status).trim()}%`);
    }
    if (args.only_active) {
      where.push('s.is_terminal = 0');
    }
    const limit = Math.min(20, Math.max(1, parseInt(args.limit, 10) || 10));
    const rows = await query(
      `SELECT a.application_id, a.job_id, j.job_title,
              CONCAT(u.first_name, ' ', u.last_name) AS candidate_name,
              js.current_job_title, js.years_of_experience,
              s.status_name AS status, ms.overall_score AS match_score, a.applied_at
         FROM Applications a
         JOIN Job_Postings j ON j.job_id = a.job_id
         JOIN Job_Seekers js ON js.seeker_id = a.seeker_id
         JOIN Users u ON u.user_id = js.user_id
         JOIN Application_Statuses s ON s.status_id = a.current_status_id
         LEFT JOIN Match_Scores ms ON ms.seeker_id = a.seeker_id AND ms.job_id = a.job_id
        WHERE ${where.join(' AND ')}
        ORDER BY COALESCE(ms.overall_score, 0) DESC, a.applied_at DESC
        LIMIT ?`,
      [...params, limit],
    );
    collector.views.add('Applications + Match_Scores');
    for (const r of rows.slice(0, 5)) {
      collector.links.set(`/employer/applications/${r.application_id}`, {
        to: `/employer/applications/${r.application_id}`,
        label: `${r.candidate_name} — ${r.job_title} (${r.status})`,
      });
    }
    return { count: rows.length, candidates: rows };
  }

  return { error: `Unknown tool: ${name}` };
}

async function callGroq({ apiKey, model, messages, tools }) {
  const res = await fetch(GROQ_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      tools,
      tool_choice: 'auto',
      temperature: 0.2,
      max_tokens: 1024,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `Groq API error (HTTP ${res.status})`;
    const err = new Error(msg);
    err.status = 502;
    throw err;
  }
  return data;
}

/** GET /api/ai/status - check whether Groq is configured */
router.get('/status', (_req, res) => {
  const { apiKey, model } = getConfig();
  res.json({ configured: Boolean(apiKey), model });
});

/**
 * POST /api/ai/chat - role-aware AI assistant powered by Groq + safe DB tools
 * Body: { message: string, history?: Array<{ role: 'user' | 'assistant', content: string }> }
 */
router.post('/chat', optionalAuth, async (req, res) => {
  const { apiKey, model } = getConfig();
  if (!apiKey) {
    return res.status(503).json({
      error: 'AI assistant is not configured. Add GROQ_API_KEY to backend/backend/.env and restart the server.',
    });
  }

  const userMessage = String(req.body?.message || '').trim();
  if (!userMessage) throw badRequest('message is required');
  if (userMessage.length > 2000) throw badRequest('message is too long (max 2000 characters)');

  const roleMode = getRoleMode(req.user);
  const tools = buildToolDefinitions(req.user);

  const systemPrompt = [
    'You are the JobPortal Executive Recruitment Assistant, connected to the live MySQL job_portal database via read-only analytical tools.',
    `Current user mode: ${roleMode.toUpperCase()}${req.user ? ` (${req.user.firstName} ${req.user.lastName})` : ' (guest visitor)'}.`,
    'Strict communication rules:',
    '- Maintain a formal, composed, and professional tone at all times. Avoid casual greetings (such as "Hi there!"), slang, and exclamation marks.',
    '- Never use emojis, emoticons, or decorative symbols.',
    '- Format replies in clean plain text only: do not use Markdown asterisks (**bold**), headings (###), or code backticks. Use simple "- " bullet lines when listing items.',
    '- Always call the provided database tools for any question about jobs, salaries, skills, categories, applications, or hiring metrics. Never fabricate data or estimate counts.',
    '- When listing jobs, state the title, company, work mode, location, and salary with currency clearly.',
    '- If a guest asks about personal applications or company hiring analytics, advise them politely to sign in with a Job Seeker or Employer account.',
  ].join('\n');

  const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
  const safeHistory = rawHistory
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-8)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 1500) }));

  const messages = [
    { role: 'system', content: systemPrompt },
    ...safeHistory,
    { role: 'user', content: userMessage },
  ];

  const collector = { views: new Set(), links: new Map() };
  let finalReply = '';

  for (let round = 0; round < 4; round++) {
    const data = await callGroq({ apiKey, model, messages, tools });
    const choice = data.choices?.[0]?.message;
    if (!choice) break;

    if (Array.isArray(choice.tool_calls) && choice.tool_calls.length > 0) {
      messages.push({
        role: 'assistant',
        content: choice.content || '',
        tool_calls: choice.tool_calls,
      });

      for (const tc of choice.tool_calls) {
        let parsedArgs = {};
        try {
          parsedArgs = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {};
        } catch {
          parsedArgs = {};
        }
        const result = await executeTool(tc.function?.name, parsedArgs, req.user, collector);
        messages.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: JSON.stringify(result),
        });
      }
      continue;
    }

    finalReply = cleanReply(choice.content);
    break;
  }

  if (!finalReply) {
    finalReply = 'The database query completed, but no summary could be generated. Please rephrase your request.';
  }

  res.json({
    reply: finalReply,
    roleMode,
    model,
    viewsUsed: [...collector.views],
    links: [...collector.links.values()],
  });
});

module.exports = router;