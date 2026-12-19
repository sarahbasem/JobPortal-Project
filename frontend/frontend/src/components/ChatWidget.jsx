import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';

const STARTERS = {
  guest: [
    'Show me remote jobs paying over 20,000 EGP',
    'Which skills are most in demand right now?',
    'What are the top hiring categories and average salaries?',
  ],
  seeker: [
    'How are my applications doing right now?',
    'Find open remote jobs matching Python or React',
    'Which skills have the most open jobs?',
  ],
  employer: [
    'Which of my jobs has the best view-to-apply rate?',
    'Who are my highest-match active candidates?',
    'Give me our overall company hiring funnel summary',
  ],
};

function getRoleMode(user) {
  if (!user) return 'guest';
  if (user.companyIds?.length) return 'employer';
  if (user.seekerId) return 'seeker';
  return 'guest';
}

export default function ChatWidget() {
  const { user } = useAuth();
  const roleMode = getRoleMode(user);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [messages, setMessages] = useState([]);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, open]);

  async function send(text) {
    const trimmed = String(text || '').trim();
    if (!trimmed || loading) return;
    setError('');
    const history = messages.map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, { role: 'user', content: trimmed }]);
    setInput('');
    setLoading(true);
    try {
      const res = await api('/ai/chat', {
        method: 'POST',
        body: { message: trimmed, history },
      });
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.reply,
          viewsUsed: res.viewsUsed || [],
          links: res.links || [],
        },
      ]);
    } catch (e) {
      setError(e.message || 'Could not reach the AI assistant');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    send(input);
  }

  const modeLabel = roleMode === 'employer'
    ? 'Employer mode'
    : roleMode === 'seeker'
      ? 'Seeker mode'
      : 'Guest mode';

  return (
    <div className="chat-widget">
      {open && (
        <section className="chat-panel" aria-label="JobPortal AI Assistant">
          <header className="chat-header">
            <div>
              <strong>JobPortal AI</strong>
              <span className="chat-mode-badge">{modeLabel}</span>
            </div>
            <div className="chat-header-actions">
              {messages.length > 0 && (
                <button
                  type="button"
                  className="chat-icon-btn"
                  onClick={() => { setMessages([]); setError(''); }}
                  title="Clear chat"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                className="chat-icon-btn"
                onClick={() => setOpen(false)}
                aria-label="Close chat"
              >
                ✕
              </button>
            </div>
          </header>

          <div className="chat-messages">
            {messages.length === 0 && (
              <div className="chat-welcome">
                <p>
                  {roleMode === 'employer'
                    ? 'Ask about your job performance, conversion rates, or top candidates.'
                    : roleMode === 'seeker'
                      ? 'Ask about open jobs, salaries, in-demand skills, or your applications.'
                      : 'Ask about open jobs, salaries, or market trends. Log in for personal insights.'}
                </p>
                <div className="chat-starters">
                  {STARTERS[roleMode].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      className="chat-starter-btn"
                      onClick={() => send(prompt)}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m, i) => (
              <div key={i} className={`chat-bubble chat-${m.role}`}>
                <div className="prewrap">{m.content}</div>
                {m.links?.length > 0 && (
                  <div className="chat-links">
                    {m.links.map((lnk) => (
                      <Link key={lnk.to} to={lnk.to} className="chat-link-chip" onClick={() => setOpen(false)}>
                        {lnk.label} →
                      </Link>
                    ))}
                  </div>
                )}
                {m.viewsUsed?.length > 0 && (
                  <div className="chat-views">
                    Queried: {m.viewsUsed.join(', ')}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="chat-bubble chat-assistant muted">
                Querying database…
              </div>
            )}
            {error && <p className="error small">{error}</p>}
            <div ref={endRef} />
          </div>

          <form className="chat-form" onSubmit={handleSubmit}>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={roleMode === 'employer' ? 'Ask about jobs or candidates…' : 'Ask about jobs or salaries…'}
              disabled={loading}
            />
            <button type="submit" className="btn" disabled={loading || !input.trim()}>
              Send
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        className="chat-fab"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        {open ? 'Close AI' : 'Ask AI'}
      </button>
    </div>
  );
}
