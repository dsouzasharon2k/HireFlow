import React from 'react';

/**
 * Shared empty-state block to reduce repetitive inline markup.
 */
export default function EmptyState({ title, description, action = null }) {
  return (
    <div className="card" style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
      {title ? <div style={{ marginBottom: 6, color: 'var(--text)', fontWeight: 600 }}>{title}</div> : null}
      {description ? <div style={{ fontSize: 13 }}>{description}</div> : null}
      {action ? <div style={{ marginTop: 10 }}>{action}</div> : null}
    </div>
  );
}

