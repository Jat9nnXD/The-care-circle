import { useEffect, useState } from "react";
import {
  IconAlert,
  IconCareCross,
  IconLogOut,
  IconRefresh,
  IconWifiOff,
} from "./Icons";
import { formatRelativeTime, formatTimeShort } from "../utils/format";

function formatSyncLabel(lastSyncedAt) {
  if (!lastSyncedAt) return "Not synced yet";
  const rel = formatRelativeTime(lastSyncedAt);
  if (!rel) return "Not synced yet";
  return rel === "Just now" ? "Synced just now" : `Synced ${rel}`;
}

export default function AppShell({
  user,
  navItems,
  activeTab,
  titleOverride = "",
  onTabChange,
  onLogout,
  onOpenEmergency,
  apiOnline,
  refreshing,
  lastSyncedAt = null,
  onRefresh,
  children,
}) {
  const [, setTick] = useState(0);
  const currentTab = navItems.find((item) => item.id === activeTab) || navItems[0];
  const isSenior = user.role === "older_adult";
  const modeLabel = isSenior ? "Senior Mode" : "Caregiver Mode";

  useEffect(() => {
    if (!lastSyncedAt) return undefined;
    const timer = setInterval(() => setTick((v) => v + 1), 30000);
    return () => clearInterval(timer);
  }, [lastSyncedAt]);

  const syncLabel = formatSyncLabel(lastSyncedAt);
  const syncTitle = lastSyncedAt ? `Last synced ${formatTimeShort(lastSyncedAt)}` : "Not synced yet";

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
              style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, color: "#ffffff" }}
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
            const isActive = item.id === activeTab;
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
                      background: isActive
                        ? "var(--green-primary)"
                        : item.badgeAlert
                          ? "var(--emergency)"
                          : "rgba(255,255,255,0.18)",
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
        <header className="cc-topbar">
          <div className="cc-topbar-left">
            <div className="cc-brand-badge cc-brand-badge-light" style={{ width: 36, height: 36 }}>
              <IconCareCross size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <h1
                className="font-serif"
                style={{
                  margin: 0,
                  fontSize: "1.18rem",
                  fontWeight: 600,
                  lineHeight: 1.2,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {titleOverride || currentTab?.title || "Care Circle"}
              </h1>
              <p
                style={{ margin: 0, fontSize: "0.76rem", color: "var(--ink-muted)" }}
                title={syncTitle}
              >
                {modeLabel} · {syncLabel}
              </p>
            </div>
          </div>

          <div className="cc-topbar-right">
            {!apiOnline && (
              <span className="cc-badge cc-badge-warn" title="Backend offline">
                <IconWifiOff size={13} />
                <span>Offline</span>
              </span>
            )}

            {onOpenEmergency && (
              <button
                type="button"
                className="cc-btn cc-btn-emergency cc-btn-sm cc-btn-pill"
                onClick={onOpenEmergency}
              >
                <IconAlert size={15} />
                <span>SOS</span>
              </button>
            )}

            <button
              type="button"
              className="cc-btn cc-btn-outline cc-btn-sm cc-btn-pill"
              onClick={onRefresh}
              disabled={refreshing}
            >
              <IconRefresh size={15} />
              <span>{refreshing ? "Syncing" : "Sync"}</span>
            </button>
          </div>
        </header>

        <main className="cc-main view-enter" key={`${user.id}-${activeTab}`}>
          {children}
        </main>
      </div>

      {/* Mobile 5-Tab Bottom Navigation Bar */}
      <nav className="cc-bottom-nav" aria-label="Bottom navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = item.id === activeTab;
          return (
            <button
              key={item.id}
              type="button"
              className={`cc-bottom-tab ${isActive ? "active" : ""}`}
              aria-current={isActive ? "page" : undefined}
              onClick={() => onTabChange(item.id)}
            >
              <Icon size={20} />
              <span>{item.shortLabel || item.label}</span>
              {item.badge > 0 && (
                <span className={`cc-tab-badge ${item.badgeAlert ? "alert" : ""}`}>
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
