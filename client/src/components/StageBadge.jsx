import React from 'react';

export function StageBadge({ stage }) {
  return <span className={`stage-badge stage-${stage}`}>{stage}</span>;
}
