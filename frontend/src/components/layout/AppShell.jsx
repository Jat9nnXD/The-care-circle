import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  IconAlert,
  IconBell,
  IconCalendar,
  IconCareCross,
  IconCheck,
  IconCheckAll,
  IconClipboard,
  IconLogOut,
  IconMenu,
  IconPeople,
  IconRefresh,
  IconWifiOff,
  IconX,
} from "../ui/Icons";
import { formatRelativeTime } from "../../utils/format";

export default function AppShell({
  user,
  navItems,
  activeTab,
  titleOverride = "",
  onTabChange,
  onNavigateView,
  onLogout,
  onOpenEmergency,
  notifications = [],
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  apiOnline,
  refreshing,
  lastSyncedAt = null,
  onRefresh,
  children,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [, setTick] = useState(0);

  const isSenior = user.role === "older_adult";
  const modeLabel = isSenior ? "Senior Mode" : "Caregiver Mode";
  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!lastSyncedAt) return undefined;
    const timer = setInterval(() => setTick((v) => v + 1), 30000);
    return () => clearInterval(timer);
  }, [lastSyncedAt]);

  useEffect(() => {
    if (!menuOpen && !alertsOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setAlertsOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen, alertsOpen]);

  const syncLabel = lastSyncedAt
    ? formatRelativeTime(lastSyncedAt) === "Just now"
      ? "Synced"
      : `Synced ${formatRelativeTime(lastSyncedAt)}`
    : "Connecting...";

  function openView(view) {
    setMenuOpen(false);
    setAlertsOpen(false);
    onNavigateView?.(view);
  }

  return (
    <div className="cc-shell">
      {/* Desktop Forest-Green Sidebar */}
      <aside className="cc-sidebar" aria-label="Primary navigation">
        <div className="cc-sidebar-brand">
          <div className="cc-brand-badge">
            <IconCareCross size={20} />
          </div>
          <div style={{ minWidth: 0 }}>
            <p
              className="font-serif"
              style={{ margin: 0, fontSize: "1.15rem", fontWeight: 700, color: "#ffffff" }}
            >
              Care Circle
            </p>
            <p style={{ margin: 0, fontSize: "0.78rem", color: "rgba(247,245,239,0.75)" }}>
              {modeLabel}
            </p>
          </div>
        </div>

        <nav className="cc-sidebar-nav" aria-label="Sections">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeTab && !titleOverride;
            return (
              <button
                key={item.id}
                type="button"
                className={`cc-sidebar-link ${isActive ? "active" : ""}`}
                aria-current={isActive ? "page" : undefined}
                onClick={() => onTabChange(item.id)}
              >
                <Icon size={19} />
                <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {item.label}
                </span>
                {item.badge > 0 && (
                  <span
                    className="cc-badge"
                    style={{
                      background: isActive ? "var(--green-primary)" : "rgba(255,255,255,0.18)",
                      color: "#ffffff",
                      padding: "2px 8px",
                    }}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}

          <div style={{ height: 1, background: "rgba(255,255,255,0.12)", margin: "8px 4px" }} />

          <button
            type="button"
            className="cc-sidebar-link"
            onClick={() => openView("appointments")}
          >
            <IconCalendar size={18} />
            <span>Appointments</span>
          </button>

          <button
            type="button"
            className="cc-sidebar-link"
            onClick={() => openView("family")}
          >
            <IconPeople size={18} />
            <span>Family &amp; Care Team</span>
          </button>

          <button
            type="button"
            className="cc-sidebar-link"
            onClick={() => openView("services")}
          >
            <IconClipboard size={18} />
            <span>{isSenior ? "Care Requests" : "Caregiver Board"}</span>
          </button>

          {onOpenEmergency && (
            <button
              type="button"
              className="cc-sidebar-link"
              style={{
                marginTop: 8,
                background: "rgba(217, 83, 79, 0.2)",
                color: "#ffd9d8",
                border: "1px solid rgba(217, 83, 79, 0.45)",
              }}
              onClick={onOpenEmergency}
            >
              <IconAlert size={19} />
              <span>Emergency SOS</span>
            </button>
          )}
        </nav>

        <div className="cc-sidebar-footer">
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "4px 6px" }}>
            <div className="cc-avatar cc-avatar-hero">{user.initials || "CC"}</div>
            <div style={{ minWidth: 0 }}>
              <p
                style={{
                  margin: 0,
                  fontWeight: 600,
                  fontSize: "0.92rem",
                  color: "#ffffff",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {user.name}
              </p>
              <p style={{ margin: 0, fontSize: "0.76rem", color: "rgba(247,245,239,0.72)" }}>
                {user.role_label || modeLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            className="cc-sidebar-link"
            style={{ minHeight: 42, color: "rgba(247,245,239,0.85)" }}
            onClick={onLogout}
          >
            <IconLogOut size={17} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="cc-main-wrap">
        {/* Clean Eldora-Style Top App Bar: Menu | Care Circle | Bell */}
        <header className="cc-app-header">
          <button
            type="button"
            className="cc-icon-btn"
            aria-label="Open menu"
            onClick={() => setMenuOpen(true)}
          >
            <IconMenu size={22} />
          </button>

          <div style={{ textAlign: "center", minWidth: 0, flex: 1 }}>
            <h1
              className="font-serif"
              style={{
                margin: 0,
                fontSize: titleOverride ? "1.18rem" : "1.35rem",
                fontWeight: 700,
                color: "var(--green-primary)",
                lineHeight: 1.15,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {titleOverride || "Care Circle"}
            </h1>
            {!apiOnline && (
              <p
                style={{
                  margin: "2px 0 0",
                  fontSize: "0.7rem",
                  color: "var(--warn)",
                  fontWeight: 600,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                }}
              >
                <IconWifiOff size={11} />
                <span>Offline</span>
              </p>
            )}
          </div>

          <button
            type="button"
            className="cc-icon-btn"
            aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
            onClick={() => setAlertsOpen(true)}
          >
            <IconBell size={22} />
            {unreadCount > 0 && (
              <span className="cc-header-dot">{unreadCount > 99 ? "99+" : unreadCount}</span>
            )}
          </button>
        </header>

        <main className="cc-main view-enter" key={`${user.id}-${activeTab}-${titleOverride}`}>
          {children}
        </main>
      </div>

      {/* 5-Tab Bottom Navigation Bar with BIG Raised Center Voice / Mic Button */}
      <nav className="cc-bottom-nav-raised" aria-label="Bottom navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = item.id === activeTab && !titleOverride;

          if (item.center) {
            return (
              <div key={item.id} className="cc-bottom-tab-center-wrap">
                <button
                  type="button"
                  className={`cc-bottom-voice-btn ${isActive ? "active" : ""}`}
                  aria-label={item.label}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => onTabChange(item.id)}
                >
                  <Icon size={28} />
                </button>
                <span className="cc-bottom-voice-label">{item.shortLabel || item.label}</span>
              </div>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              className={`cc-bottom-tab ${isActive ? "active" : ""}`}
              aria-current={isActive ? "page" : undefined}
              onClick={() => onTabChange(item.id)}
            >
              <Icon size={21} />
              <span>{item.shortLabel || item.label}</span>
              {item.badge > 0 && (
                <span className={`cc-tab-badge ${item.badgeAlert ? "alert" : ""}`}>
                  {item.badge > 99 ? "99+" : item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Slide-out Left Menu Drawer */}
      {menuOpen &&
        createPortal(
          <div
            className="cc-drawer-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMenuOpen(false);
            }}
          >
            <div className="cc-drawer">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div className="cc-brand-badge">
                    <IconCareCross size={18} />
                  </div>
                  <div>
                    <p className="font-serif" style={{ margin: 0, fontWeight: 700, fontSize: "1.1rem" }}>
                      Care Circle
                    </p>
                    <p style={{ margin: 0, fontSize: "0.76rem", color: "var(--ink-muted)" }}>
                      {modeLabel} · {syncLabel}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="cc-icon-btn"
                  aria-label="Close menu"
                  onClick={() => setMenuOpen(false)}
                >
                  <IconX size={20} />
                </button>
              </div>

              <div className="cc-card-soft" style={{ padding: 14, display: "flex", alignItems: "center", gap: 10 }}>
                <div className="cc-avatar">{user.initials || "CC"}</div>
                <div style={{ minWidth: 0 }}>
                  <p style={{ margin: 0, fontWeight: 700 }}>{user.name}</p>
                  <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--ink-secondary)" }}>
                    {user.phone || user.role_label}
                  </p>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <button type="button" className="cc-drawer-link" onClick={() => openView("appointments")}>
                  <IconCalendar size={19} />
                  <span>Doctor Appointments</span>
                </button>
                <button type="button" className="cc-drawer-link" onClick={() => openView("family")}>
                  <IconPeople size={19} />
                  <span>Family &amp; Care Team</span>
                </button>
                <button type="button" className="cc-drawer-link" onClick={() => openView("services")}>
                  <IconClipboard size={19} />
                  <span>{isSenior ? "Care Requests & Tasks" : "Caregiver Dashboard"}</span>
                </button>
                <button
                  type="button"
                  className="cc-drawer-link"
                  style={{
                    background: "var(--emergency-bg)",
                    borderColor: "var(--emergency-border)",
                    color: "var(--emergency-dark)",
                  }}
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenEmergency?.();
                  }}
                >
                  <IconAlert size={19} />
                  <span>Emergency SOS</span>
                </button>
                <button
                  type="button"
                  className="cc-drawer-link"
                  disabled={refreshing}
                  onClick={() => {
                    onRefresh?.();
                    setMenuOpen(false);
                  }}
                >
                  <IconRefresh size={18} />
                  <span>{refreshing ? "Syncing..." : "Sync Data Now"}</span>
                </button>
              </div>

              <div style={{ marginTop: "auto", paddingTop: 12, borderTop: "1px solid var(--border)" }}>
                <button
                  type="button"
                  className="cc-btn cc-btn-outline"
                  style={{ width: "100%" }}
                  onClick={() => {
                    setMenuOpen(false);
                    onLogout();
                  }}
                >
                  <IconLogOut size={17} />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Slide-out Right Notifications Drawer */}
      {alertsOpen &&
        createPortal(
          <div
            className="cc-drawer-backdrop right"
            role="dialog"
            aria-modal="true"
            aria-label="Notifications"
            onClick={(e) => {
              if (e.target === e.currentTarget) setAlertsOpen(false);
            }}
          >
            <div className="cc-drawer">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <IconBell size={20} />
                  <h2 className="font-serif" style={{ margin: 0, fontSize: "1.2rem" }}>
                    Alerts
                  </h2>
                  {unreadCount > 0 && (
                    <span className="cc-badge cc-badge-alert">{unreadCount}</span>
                  )}
                </div>
                <button
                  type="button"
                  className="cc-icon-btn"
                  aria-label="Close notifications"
                  onClick={() => setAlertsOpen(false)}
                >
                  <IconX size={20} />
                </button>
              </div>

              {onMarkAllNotificationsRead && unreadCount > 0 && (
                <button
                  type="button"
                  className="cc-btn cc-btn-secondary cc-btn-sm"
                  onClick={onMarkAllNotificationsRead}
                >
                  <IconCheckAll size={16} />
                  <span>Mark all read</span>
                </button>
              )}

              {notifications.length === 0 ? (
                <p style={{ color: "var(--ink-muted)", fontSize: "0.94rem" }}>
                  No alerts right now. You&apos;re all caught up.
                </p>
              ) : (
                <div className="cc-stack" style={{ gap: 10 }}>
                  {notifications.slice(0, 15).map((item) => {
                    const sev = item.severity || item.level || "info";
                    return (
                      <div
                        key={item.id}
                        className="cc-card"
                        style={{
                          padding: 13,
                          background: item.read ? "var(--bg-subtle)" : "var(--bg-surface)",
                          borderColor:
                            sev === "urgent" && !item.read ? "var(--emergency-border)" : "var(--border)",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 4 }}>
                          <span
                            className={`cc-badge ${
                              sev === "urgent"
                                ? "cc-badge-alert"
                                : sev === "warning"
                                  ? "cc-badge-warn"
                                  : sev === "success"
                                    ? "cc-badge-ok"
                                    : "cc-badge-info"
                            }`}
                          >
                            {sev === "urgent" ? "Urgent" : sev === "warning" ? "Reminder" : sev === "success" ? "Done" : "Update"}
                          </span>
                          <span style={{ fontSize: "0.74rem", color: "var(--ink-muted)" }}>
                            {formatRelativeTime(item.created_at)}
                          </span>
                        </div>
                        {item.title && (
                          <p style={{ margin: "2px 0", fontWeight: 700, fontSize: "0.9rem" }}>
                            {item.title}
                          </p>
                        )}
                        <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--ink-secondary)" }}>
                          {item.message}
                        </p>
                        {!item.read && onMarkNotificationRead && (
                          <button
                            type="button"
                            className="cc-btn cc-btn-outline cc-btn-sm"
                            style={{ marginTop: 8, minHeight: 34 }}
                            onClick={() => onMarkNotificationRead(item.id)}
                          >
                            <IconCheck size={14} />
                            <span>Mark read</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
