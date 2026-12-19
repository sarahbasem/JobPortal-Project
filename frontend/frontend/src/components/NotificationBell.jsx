import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { timeAgo } from '../format.js';

const POLL_MS = 30000;

export default function NotificationBell() {
  const { isSeeker, isEmployer } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState({ unread_count: 0, items: [] });
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  const load = useCallback(() => {
    api('/notifications').then(setData).catch(() => { /* offline or session ended: api.js handles the logout */ });
  }, []);

  // Poll every 30 seconds, and again when the tab becomes visible.
  useEffect(() => {
    load();
    const t = setInterval(load, POLL_MS);
    const onVisible = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVisible); };
  }, [load]);

  // Close when clicking elsewhere.
  useEffect(() => {
    const close = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  // Where a notification leads (the database stores no link, so it depends on type and role).
  function target(n) {
    if (n.notification_type === 'INTERVIEW') return '/interviews';
    if (n.notification_type === 'SUPPORT') return '/support';
    if (n.notification_type === 'SUBSCRIPTION') return '/billing';
    if (n.notification_type === 'APPLICATION' || n.notification_type === 'OFFER') return isSeeker ? '/applications' : '/employer';
    return null;
  }

  async function openItem(n) {
    setOpen(false);
    if (!n.read_at) {
      setData((d) => ({ unread_count: Math.max(0, d.unread_count - 1), items: d.items.map((x) => (x.notification_id === n.notification_id ? { ...x, read_at: new Date().toISOString() } : x)) }));
      api(`/notifications/${n.notification_id}/read`, { method: 'PATCH' }).catch(() => {});
    }
    const to = target(n);
    if (to) navigate(to);
  }

  async function readAll() {
    await api('/notifications/read-all', { method: 'POST' }).catch(() => {});
    load();
  }

  if (!isSeeker && !isEmployer && data.items.length === 0) return null;
  return (
    <div className="bell" ref={box}>
      <button className="bell-btn" onClick={() => { setOpen(!open); if (!open) load(); }} aria-label="Notifications">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        {data.unread_count > 0 && <span className="bell-count">{data.unread_count > 9 ? '9+' : data.unread_count}</span>}
      </button>
      {open && (
        <div className="bell-menu">
          <div className="bell-head">
            <strong>Notifications</strong>
            {data.unread_count > 0 && <button className="tag-btn" onClick={readAll}>Mark all read</button>}
          </div>
          {data.items.length === 0 && <p className="muted small bell-empty">You have no notifications.</p>}
          <div className="bell-list">
            {data.items.slice(0, 15).map((n) => (
              <button key={n.notification_id} className={`bell-item ${n.read_at ? '' : 'unread'}`} onClick={() => openItem(n)}>
                <span className="bell-title">{n.notification_title}</span>
                <span className="bell-body">{n.notification_body}</span>
                <span className="muted small">{timeAgo(n.created_at)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
