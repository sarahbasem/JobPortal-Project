export const num = (n) => (n == null ? null : Number(n).toLocaleString('en-US'));

/** "EGP 25,000 – 40,000" or null when the job carries no salary (internships/volunteering). */
export function salaryRange(j) {
  const a = num(j.minimum_salary);
  const b = num(j.maximum_salary);
  if (!a && !b) return null;
  return `${j.currency_code || ''} ${a && b ? `${a} – ${b}` : a || b}`.trim();
}

export const shortDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

export function timeAgo(d) {
  if (!d) return '';
  const days = Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  return shortDate(d);
}

export const cap = (s) => (s ? s.charAt(0) + s.slice(1).toLowerCase() : '');
