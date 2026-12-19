import { AlertCircle } from 'lucide-react';

export default function ErrorBanner({ message }) {
  if (!message) return null;
  return (
    <div className="error-banner" role="alert">
      <AlertCircle size={17} strokeWidth={2} aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
