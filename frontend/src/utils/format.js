export const REQUEST_STATUS_META = {
  pending: { label: "Waiting", cls: "badge-warn" },
  assigned: { label: "Assigned", cls: "badge-blue" },
  accepted: { label: "In Progress", cls: "badge-blue" },
  completed: { label: "Completed", cls: "badge-ok" },
  escalated: { label: "Escalated", cls: "badge-alert" },
};

export function formatTimeShort(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}
