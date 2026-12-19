const GRADIENTS = [
  'linear-gradient(135deg, #6366F1, #22D3EE)',
  'linear-gradient(135deg, #8B5CF6, #EC4899)',
  'linear-gradient(135deg, #0EA5E9, #10B981)',
  'linear-gradient(135deg, #F59E0B, #EF4444)',
  'linear-gradient(135deg, #14B8A6, #6366F1)',
  'linear-gradient(135deg, #EC4899, #F97316)',
  'linear-gradient(135deg, #3B82F6, #8B5CF6)',
];

function hashName(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return h % GRADIENTS.length;
}

function getInitials(name) {
  const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export default function Avatar({ name, size = 'md', shape = 'square' }) {
  const safe = String(name || '?');
  return (
    <span
      className={`avatar avatar-${size} avatar-${shape}`}
      style={{ background: GRADIENTS[hashName(safe)] }}
      aria-hidden="true"
    >
      {getInitials(safe)}
    </span>
  );
}
