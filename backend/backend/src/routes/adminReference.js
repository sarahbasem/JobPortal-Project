// Table-driven maintenance of reference data for the admin page. Every table and column that may be edited is listed
// here (a whitelist), so the generic routes can never touch anything else. Types: text, longtext, int, decimal, bool,
// select (fixed options), fk (options come from another table).
const T = (key, label, table, pk, columns, extra = {}) => ({ key, label, table, pk, columns, orderBy: extra.orderBy || columns[0].name, noDelete: !!extra.noDelete, note: extra.note });
const col = (name, label, type, o = {}) => ({ name, label, type, required: !!o.required, ...o });

const REFERENCE = [
  T('industries', 'Industries', 'Industries', 'industry_id', [col('industry_name', 'Name', 'text', { required: true }), col('description', 'Description', 'text')]),
  T('job_categories', 'Job categories', 'Job_Categories', 'category_id', [col('category_name', 'Name', 'text', { required: true }), col('description', 'Description', 'text'),
    col('parent_category_id', 'Parent category', 'fk', { ref: { table: 'Job_Categories', id: 'category_id', label: 'category_name' } })]),
  T('job_types', 'Job types', 'Job_Types', 'job_type_id', [col('type_name', 'Name', 'text', { required: true }), col('description', 'Description', 'text')], { note: 'Internship and Volunteering are required by the extension tables.' }),
  T('experience_levels', 'Experience levels', 'Experience_Levels', 'experience_level_id', [col('level_name', 'Name', 'text', { required: true }),
    col('minimum_years', 'Min years', 'int'), col('maximum_years', 'Max years', 'int'), col('description', 'Description', 'text')]),
  T('skill_categories', 'Skill categories', 'Skill_Categories', 'skill_category_id', [col('category_name', 'Name', 'text', { required: true }), col('description', 'Description', 'text')]),
  T('skills', 'Skills', 'Skills', 'skill_id', [col('skill_name', 'Name', 'text', { required: true }),
    col('skill_category_id', 'Category', 'fk', { ref: { table: 'Skill_Categories', id: 'skill_category_id', label: 'category_name' } }), col('description', 'Description', 'text')]),
  T('skill_synonyms', 'Skill synonyms', 'Skill_Synonyms', 'synonym_id', [col('synonym_name', 'Synonym', 'text', { required: true }),
    col('skill_id', 'Skill', 'fk', { required: true, ref: { table: 'Skills', id: 'skill_id', label: 'skill_name' } })], { note: 'A synonym must not equal an existing skill name.' }),
  T('benefits', 'Benefits', 'Benefits', 'benefit_id', [col('benefit_name', 'Name', 'text', { required: true }), col('description', 'Description', 'text')]),
  T('interview_types', 'Interview types', 'Interview_Types', 'interview_type_id', [col('type_name', 'Name', 'text', { required: true }), col('description', 'Description', 'text')]),
  T('languages', 'Languages', 'Languages', 'language_id', [col('language_name', 'Name', 'text', { required: true }), col('iso_code', 'ISO code', 'text', { required: true, max: 3 })]),
  T('currencies', 'Currencies', 'Currencies', 'currency_id', [col('currency_code', 'Code (ISO 4217)', 'text', { required: true, max: 3 }),
    col('currency_name', 'Name', 'text', { required: true }), col('currency_symbol', 'Symbol', 'text')]),
  T('countries', 'Countries', 'Countries', 'country_id', [col('country_name', 'Name', 'text', { required: true }), col('iso_code', 'ISO code (2 letters)', 'text', { required: true, max: 2 })]),
  T('cities', 'Cities', 'Cities', 'city_id', [col('city_name', 'City', 'text', { required: true }),
    col('country_id', 'Country', 'fk', { required: true, ref: { table: 'Countries', id: 'country_id', label: 'country_name' } }), col('region_name', 'Region', 'text')]),
  T('agencies', 'Recruitment agencies', 'Agencies', 'agency_id', [col('agency_name', 'Name', 'text', { required: true }), col('registration_number', 'Registration no.', 'text'),
    col('website_url', 'Website', 'text'), col('contact_email', 'Contact e-mail', 'text', { required: true }), col('contact_phone', 'Contact phone', 'text')]),
  T('plans', 'Subscription plans', 'Subscription_Plans', 'plan_id', [col('plan_code', 'Code', 'text', { required: true }), col('plan_name', 'Name', 'text', { required: true }),
    col('target_audience', 'Audience', 'select', { required: true, options: ['JOB_SEEKER', 'EMPLOYER'] }), col('price', 'Price', 'decimal', { required: true }),
    col('currency_id', 'Currency', 'fk', { required: true, ref: { table: 'Currencies', id: 'currency_id', label: 'currency_code' } }),
    col('billing_cycle', 'Billing cycle', 'select', { required: true, options: ['MONTHLY', 'QUARTERLY', 'YEARLY'] }),
    col('max_active_jobs', 'Max active jobs (empty = unlimited)', 'int'), col('description', 'Description', 'longtext'), col('is_active', 'Active', 'bool')],
  { noDelete: true, note: 'Plans are deactivated, never deleted. Job seeker plans cannot have a job limit.' }),
  T('notification_templates', 'Notification templates', 'Notification_Templates', 'template_id', [col('template_code', 'Code', 'text', { required: true }),
    col('channel', 'Channel', 'select', { required: true, options: ['IN_APP', 'EMAIL', 'SMS', 'PUSH'] }), col('subject_template', 'Subject', 'text'),
    col('body_template', 'Body', 'longtext', { required: true }), col('is_active', 'Active', 'bool')]),
  T('permissions', 'Permissions', 'Permissions', 'permission_id', [col('permission_code', 'Code', 'text', { required: true }),
    col('permission_name', 'Name', 'text', { required: true }), col('description', 'Description', 'text')], { note: 'Never rename a code once released. Assign permissions to roles in the Roles tab.' }),
  T('roles', 'Roles', 'Roles', 'role_id', [col('role_name', 'Name', 'text', { required: true }), col('description', 'Description', 'text')]),
];

module.exports = { REFERENCE, byKey: (k) => REFERENCE.find((r) => r.key === k) };
