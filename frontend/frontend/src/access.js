/**
 * Can this user open this page? Mirrors the role rules in App.jsx. Used after login so a saved
 * "return to" address (for example /admin from the previous user) is never opened by someone without access.
 */
export function canOpen(path, user) {
  if (!user) return false;
  const roles = user.roles || [];
  const employer = (user.companyIds || []).length > 0;
  const seeker = !!user.seekerId;
  const p = String(path || '/');
  if (p.startsWith('/admin')) return roles.includes('Admin');
  if (p.startsWith('/recruiter')) return roles.includes('Recruiter');
  if (p.startsWith('/employer') || p.startsWith('/company')) return employer;
  if (['/applications', '/profile', '/saved', '/matches'].some((x) => p === x || p.startsWith(`${x}/`))) return seeker;
  return true;
}
