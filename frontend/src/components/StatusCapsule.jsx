import React from "react";

const STATUS_LABELS = {
  checking: "Connecting…",
  waking: "Waking up server…",
  online: "Connected",
  offline: "Server unavailable",
};

export function StatusCapsule({ status }) {
  const label = STATUS_LABELS[status] || STATUS_LABELS.checking;

  return (
    <aside className={`status-capsule status-${status}`} aria-label="System status">
      <span className="status-capsule-dot" aria-hidden="true" />
      <span role="status" aria-live="polite">{label}</span>
    </aside>
  );
}
