import React from 'react';

/**
 * Shared page header primitive for consistent title/subtitle/actions layout.
 */
export default function PageHeader({ title, subtitle, actions = null }) {
  return (
    <div className="page-header">
      <div>
        <div className="page-title">{title}</div>
        {subtitle ? <div className="page-subtitle">{subtitle}</div> : null}
      </div>
      {actions}
    </div>
  );
}

