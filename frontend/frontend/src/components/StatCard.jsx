import { useEffect, useState } from 'react';

export default function StatCard({ icon: Icon, value, label, suffix = '' }) {
  const isNumeric = typeof value === 'number' && Number.isFinite(value);
  const [display, setDisplay] = useState(isNumeric ? 0 : value);

  useEffect(() => {
    if (!isNumeric) {
      setDisplay(value);
      return;
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || value === 0) {
      setDisplay(value);
      return;
    }
    let raf = 0;
    const duration = 520;
    const start = performance.now();
    const isFloat = !Number.isInteger(value);

    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = value * eased;
      setDisplay(isFloat ? Number(next.toFixed(1)) : Math.round(next));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [isNumeric, value]);

  const formatted = isNumeric ? display.toLocaleString('en-US') : display;

  return (
    <div className="stat-card">
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        {Icon && (
          <span className="stat-icon" aria-hidden="true">
            <Icon size={17} strokeWidth={2} />
          </span>
        )}
      </div>
      <span className="stat-value">
        {formatted}
        {suffix}
      </span>
    </div>
  );
}
