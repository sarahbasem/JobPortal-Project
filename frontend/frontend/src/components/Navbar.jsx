import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';
import NotificationBell from './NotificationBell.jsx';

const THEME_KEY = 'jobportal-theme';

function getInitialTheme() {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export default function Navbar() {
  const { user, isSeeker, isEmployer, isAgent, isAdmin, isRecruiter, logout } = useAuth();
  const navigate = useNavigate();
  const [theme, setTheme] = useState(getInitialTheme);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.dataset.theme = 'dark';
    } else {
      delete root.dataset.theme;
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore storage restrictions
    }
  }, [theme]);

  function toggleTheme() {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }

  async function handleLogout() {
    navigate('/', { replace: true }); // leave the protected page first, so the login page does not remember it
    await logout();
  }

  const isDark = theme === 'dark';

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand">Job<span>Portal</span></Link>
        <nav className="nav-links">
          <NavLink to="/" end>Home</NavLink>
          <NavLink to="/jobs">Jobs</NavLink>
          {isSeeker && <NavLink to="/applications">My applications</NavLink>}
          {isSeeker && <NavLink to="/saved">Saved</NavLink>}
          {(isSeeker || isEmployer) && <NavLink to="/interviews">Interviews</NavLink>}
          {isSeeker && <NavLink to="/matches">Matches</NavLink>}
          {isSeeker && <NavLink to="/profile">My profile</NavLink>}
          {isEmployer && <NavLink to="/employer" end>Dashboard</NavLink>}
          {isEmployer && <NavLink to="/employer/jobs/new">Post a job</NavLink>}
          {isEmployer && <NavLink to="/company">Company</NavLink>}
          {isRecruiter && <NavLink to="/recruiter">Recruiter</NavLink>}
          {isAdmin && <NavLink to="/admin">Admin</NavLink>}
          {(isSeeker || isEmployer) && <NavLink to="/billing">Billing</NavLink>}
          {user && <NavLink to="/support">Support</NavLink>}
        </nav>
        <div className="nav-right">
          {user ? (
            <>
              <NotificationBell />
              <span className="who">
                {user.firstName} <small>{isAdmin ? 'Admin' : isAgent ? 'Support agent' : isEmployer ? 'Employer' : isSeeker ? 'Job seeker' : 'User'}</small>
              </span>
              <button className="btn btn-outline" onClick={handleLogout}>Log out</button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-outline">Log in</Link>
              <Link to="/register" className="btn">Sign up</Link>
            </>
          )}
          <button
            type="button"
            className="theme-toggle"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-pressed={isDark}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            <span className="theme-toggle-icon" aria-hidden="true">
              {isDark ? (
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
            </span>
            <span className="theme-toggle-label">{isDark ? 'Light' : 'Dark'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
