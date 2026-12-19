import { cap } from '../format.js';

const STATUS_CLASS = { OPEN: 'status-submitted', IN_PROGRESS: 'status-under-review', WAITING_USER: 'status-interview', RESOLVED: 'status-hired', CLOSED: 'status-withdrawn' };
export const tidy = (s) => cap(String(s).replace(/_/g, ' '));

export function TicketStatus({ s }) {
  return <span className={`badge ${STATUS_CLASS[s] || ''}`}>{tidy(s)}</span>;
}
export function Priority({ p }) {
  return <span className={`tag ${p === 'URGENT' || p === 'HIGH' ? 'tag-warn' : ''}`}>{tidy(p)}</span>;
}
