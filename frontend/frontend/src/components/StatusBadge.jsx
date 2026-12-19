export default function StatusBadge({ status }) {
  return <span className={`badge status-${status.toLowerCase().replace(/\s+/g, '-')}`}>{status}</span>;
}
