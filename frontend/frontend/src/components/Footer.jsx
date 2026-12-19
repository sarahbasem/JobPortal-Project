import { Link } from 'react-router-dom';
import { Briefcase } from 'lucide-react';
import { useAuth } from '../AuthContext.jsx';

export default function Footer() {
  const { user, isSeeker, isEmployer } = useAuth();

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <Link to="/" className="brand" style={{ marginBottom: 10 }}>
              <span className="brand-mark" aria-hidden="true">
                <Briefcase size={16} strokeWidth={2.4} />
              </span>
              <span>
                Job<span className="gradient-text">Portal</span>
              </span>
            </Link>
            <p className="muted small" style={{ maxWidth: 300 }}>
              Connecting verified companies and ambitious talent with transparent salaries, live hiring analytics, and an AI recruitment assistant.
            </p>
          </div>

          <div className="footer-col">
            <h4>Explore</h4>
            <ul>
              <li><Link to="/jobs">Browse all jobs</Link></li>
              <li><Link to="/jobs?work_mode=REMOTE">Remote roles</Link></li>
              <li><Link to="/jobs?work_mode=HYBRID">Hybrid roles</Link></li>
              <li><Link to="/jobs?work_mode=ONSITE">On-site roles</Link></li>
            </ul>
          </div>

          <div className="footer-col">
            <h4>For Employers</h4>
            <ul>
              <li><Link to={isEmployer ? '/employer' : '/register'}>Hiring dashboard</Link></li>
              <li><Link to={isEmployer ? '/employer/jobs/new' : '/register'}>Post a job</Link></li>
              <li><Link to="/">Market insights</Link></li>
            </ul>
          </div>

          <div className="footer-col">
            <h4>Account</h4>
            <ul>
              {!user && (
                <>
                  <li><Link to="/login">Log in</Link></li>
                  <li><Link to="/register">Create account</Link></li>
                </>
              )}
              {isSeeker && (
                <>
                  <li><Link to="/applications">My applications</Link></li>
                  <li><Link to="/saved">Saved jobs</Link></li>
                </>
              )}
              {isEmployer && (
                <>
                  <li><Link to="/employer">Employer dashboard</Link></li>
                  <li><Link to="/employer/jobs/new">Post a new role</Link></li>
                </>
              )}
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} JobPortal Recruitment Platform.</span>
          <span>Powered by MySQL Gold Views &amp; Groq AI</span>
        </div>
      </div>
    </footer>
  );
}
