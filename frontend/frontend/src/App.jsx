import { Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar.jsx';
import ChatWidget from './components/ChatWidget.jsx';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Jobs from './pages/Jobs.jsx';
import JobDetail from './pages/JobDetail.jsx';
import MyApplications from './pages/MyApplications.jsx';
import ApplicationDetail from './pages/ApplicationDetail.jsx';
import Interviews from './pages/Interviews.jsx';
import Profile from './pages/Profile.jsx';
import SavedJobs from './pages/SavedJobs.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import EmployerDashboard from './pages/EmployerDashboard.jsx';
import PostJob from './pages/PostJob.jsx';
import JobApplicants from './pages/JobApplicants.jsx';
import ApplicationReview from './pages/ApplicationReview.jsx';
import Support from './pages/Support.jsx';
import Billing from './pages/Billing.jsx';
import Admin from './pages/Admin.jsx';
import Company from './pages/Company.jsx';
import Recruiter from './pages/Recruiter.jsx';
import Matches from './pages/Matches.jsx';
import SupportTicket from './pages/SupportTicket.jsx';

export default function App() {
  return (
    <>
      <Navbar />
      <main className="container">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/jobs" element={<Jobs />} />
          <Route path="/jobs/:id" element={<JobDetail />} />
          <Route path="/applications" element={<ProtectedRoute role="seeker"><MyApplications /></ProtectedRoute>} />
          <Route path="/applications/:id" element={<ProtectedRoute role="seeker"><ApplicationDetail /></ProtectedRoute>} />
          <Route path="/interviews" element={<ProtectedRoute><Interviews /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute role="seeker"><Profile /></ProtectedRoute>} />
          <Route path="/saved" element={<ProtectedRoute role="seeker"><SavedJobs /></ProtectedRoute>} />
          <Route path="/employer" element={<ProtectedRoute role="employer"><EmployerDashboard /></ProtectedRoute>} />
          <Route path="/employer/jobs/new" element={<ProtectedRoute role="employer"><PostJob /></ProtectedRoute>} />
          <Route path="/employer/jobs/:id/applications" element={<ProtectedRoute role="employer"><JobApplicants /></ProtectedRoute>} />
          <Route path="/employer/applications/:id" element={<ProtectedRoute role="employer"><ApplicationReview /></ProtectedRoute>} />
          <Route path="/admin" element={<ProtectedRoute role="admin"><Admin /></ProtectedRoute>} />
          <Route path="/company" element={<ProtectedRoute role="employer"><Company /></ProtectedRoute>} />
          <Route path="/recruiter" element={<ProtectedRoute role="recruiter"><Recruiter /></ProtectedRoute>} />
          <Route path="/matches" element={<ProtectedRoute role="seeker"><Matches /></ProtectedRoute>} />
          <Route path="/billing" element={<ProtectedRoute><Billing /></ProtectedRoute>} />
          <Route path="/support" element={<ProtectedRoute><Support /></ProtectedRoute>} />
          <Route path="/support/:id" element={<ProtectedRoute><SupportTicket /></ProtectedRoute>} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="*" element={<p className="muted">Page not found.</p>} />
        </Routes>
      </main>
      <ChatWidget />
    </>
  );
}
