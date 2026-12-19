export function SkeletonJobGrid({ count = 6 }) {
  return (
    <div className="grid-3" aria-busy="true" aria-label="Loading jobs">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <div className="skeleton-box" style={{ width: 44, height: 44, borderRadius: 12 }} />
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="skeleton-line lg" />
              <div className="skeleton-line md" />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <div className="skeleton-box" style={{ width: 72, height: 24 }} />
            <div className="skeleton-box" style={{ width: 64, height: 24 }} />
          </div>
          <div className="skeleton-line sm" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonList({ count = 4 }) {
  return (
    <div className="list" aria-busy="true" aria-label="Loading items">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="row-card">
          <div className="row-card-left">
            <div className="skeleton-box" style={{ width: 44, height: 44, borderRadius: 12 }} />
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="skeleton-line lg" />
              <div className="skeleton-line md" />
            </div>
          </div>
          <div className="skeleton-box" style={{ width: 96, height: 32, borderRadius: 999 }} />
        </div>
      ))}
    </div>
  );
}
