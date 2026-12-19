import { useEffect, useState } from "react";
import {
  IconCareCross,
  IconLogOut,
  IconRefresh,
  IconUserSwitch,
  IconWifiOff,
  IconX,
} from "./Icons";
import { PROFILES } from "../data/mockData";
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
  onTabChange,
  onSwitchUser,
  onLogout,
  apiOnline,
  refreshing,
  lastSyncedAt = null,
  onRefresh,
  children,
}) {
  const [mobileMenuKey, setMobileMenuKey] = useState(null);
  const [, setTick] = useState(0);
  const currentMenuKey = `${user.id}-${activeTab}`;
  const showMobileMenu = mobileMenuKey === currentMenuKey;

  const currentTab = navItems.find((item) => item.id === activeTab) || navItems[0];
  const userRoleLabel = user.role_label || user.roleLabel || "";

  useEffect(() => {
    if (!lastSyncedAt) return undefined;
    const timer = setInterval(() => {
      setTick((value) => value + 1);
    }, 30000);
    return () => clearInterval(timer);
  }, [lastSyncedAt]);

  useEffect(() => {
    if (!showMobileMenu) return undefined;
    function handleKeyDown(event) {
      if (event.key === "Escape") setMobileMenuKey(null);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showMobileMenu]);

  const syncLabel = formatSyncLabel(lastSyncedAt);
  const syncTitle = lastSyncedAt ? `Last synced ${formatTimeShort(lastSyncedAt)}` : "Not synced yet";

  return (
    <div className="workspace-shell">
      {/* Desktop Sidebar */}
      <aside className="sidebar" aria-label="Primary navigation">
        <div className="sidebar-brand">
          <div className="brand-mark" style={{ width: 34, height: 34 }}>
            <IconCareCross size={18} />
          </div>
          <div style={{ minWidth: 0 }}>
            <p className="sidebar-brand-title">The Care Circle</p>
            <p className="sidebar-brand-sub">{userRoleLabel}</p>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Sections">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                className={`side-nav-btn ${isActive ? "active" : ""} ${item.prominent ? "is-prominent" : ""}`}
                aria-current={isActive ? "page" : undefined}
                onClick={() => onTabChange(item.id)}
              >
                <Icon size={18} />
                <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {item.label}
                </span>
                {item.badge > 0 && (
                  <span className={`side-nav-badge tabular ${item.badgeAlert ? "alert" : ""}`}>
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <p className="sidebar-mini-label">Switch Role</p>
            <div className="role-switch-list">
              {PROFILES.map((profile) => {
                const isCurrent = profile.id === user.id;
                const roleLabel = profile.role_label || profile.roleLabel || "";
                return (
                  <button
                    key={profile.id}
                    type="button"
                    className={`role-switch-btn ${isCurrent ? "active" : ""}`}
                    aria-pressed={isCurrent}
                    onClick={() => onSwitchUser(profile)}
                  >
                    <span className="mini-avatar">{profile.initials}</span>
                    <span
                      style={{
                        minWidth: 0,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {profile.name} · {roleLabel.split(" ")[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            className="btn-outline-sm"
            onClick={onLogout}
            style={{ width: "100%", justifyContent: "center" }}
          >
            <IconLogOut size={15} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="workspace-main">
        <header className="workspace-topbar">
          <div className="topbar-left">
            <div className="brand-mark mobile-brand-mark" style={{ width: 32, height: 32 }}>
              <IconCareCross size={17} />
            </div>
            <div style={{ minWidth: 0 }}>
              <p className="topbar-title">{currentTab?.title || currentTab?.label}</p>
              <p className="topbar-sub">
                {user.name} · {userRoleLabel}
              </p>
            </div>
          </div>

          <div className="topbar-right">
            <span className="sync-meta tabular" title={syncTitle}>
              {syncLabel}
            </span>

            <span
              className={`status-dot-pill ${apiOnline ? "" : "offline"}`}
              title={
                apiOnline
                  ? "Connected to FastAPI backend"
                  : "Backend offline — using local demo mode"
              }
            >
              {apiOnline ? <span className="status-dot" /> : <IconWifiOff size={13} />}
              <span>{apiOnline ? "Live API" : "Local Demo"}</span>
            </span>

            <button
              type="button"
              className="btn-outline-sm"
              onClick={onRefresh}
              disabled={refreshing}
              aria-label="Refresh data"
              title={syncTitle}
            >
              <IconRefresh size={15} />
              <span className="topbar-btn-label">{refreshing ? "Syncing..." : "Refresh"}</span>
            </button>

            <button
              type="button"
              className="btn-outline-sm mobile-role-select"
              onClick={() => setMobileMenuKey((prev) => (prev === currentMenuKey ? null : currentMenuKey))}
              aria-expanded={showMobileMenu}
              aria-controls="mobile-role-drawer"
              aria-label={showMobileMenu ? "Close role switcher" : "Switch role"}
            >
              {showMobileMenu ? <IconX size={15} /> : <IconUserSwitch size={15} />}
              <span className="topbar-btn-label">Role</span>
            </button>
          </div>
        </header>

        {/* Mobile Role Switcher Drawer */}
        {showMobileMenu && (
          <section
            id="mobile-role-drawer"
            className="panel mobile-drawer notice-enter"
            aria-label="Switch active profile"
          >
            <div className="mobile-drawer-head">
              <p className="sidebar-mini-label" style={{ padding: 0 }}>
                Switch Active Profile
              </p>
              <button
                type="button"
                className="icon-close-btn"
                onClick={() => setMobileMenuKey(null)}
                aria-label="Close role switcher"
              >
                <IconX size={16} />
              </button>
            </div>

            <div className="role-switch-list">
              {PROFILES.map((profile) => {
                const isCurrent = profile.id === user.id;
                const roleLabel = profile.role_label || profile.roleLabel || "";
                return (
                  <button
                    key={profile.id}
                    type="button"
                    className={`role-switch-btn ${isCurrent ? "active" : ""}`}
                    aria-pressed={isCurrent}
                    onClick={() => {
                      onSwitchUser(profile);
                      setMobileMenuKey(null);
                    }}
                  >
                    <span className="mini-avatar">{profile.initials}</span>
                    <span>
                      {profile.name} — {roleLabel}
                    </span>
                  </button>
                );
              })}
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                paddingTop: 8,
                borderTop: "1px solid var(--border)",
              }}
            >
              <span className="field-note tabular" title={syncTitle}>
                {syncLabel}
              </span>
              <button
                type="button"
                className="btn-outline-sm"
                onClick={() => {
                  setMobileMenuKey(null);
                  onLogout();
                }}
              >
                <IconLogOut size={14} />
                <span>Sign Out</span>
              </button>
            </div>
          </section>
        )}

        <main key={`${user.id}-${activeTab}`} className="workspace-body view-enter">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation (max 5 tabs) */}
      <nav className="bottom-nav" aria-label="Mobile navigation">
        {navItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const isActive = item.id === activeTab;
          return (
            <button
              key={item.id}
              type="button"
              className={`bottom-nav-btn ${isActive ? "active" : ""} ${item.prominent ? "is-prominent" : ""}`}
              aria-current={isActive ? "page" : undefined}
              onClick={() => onTabChange(item.id)}
            >
              <Icon size={19} />
              {item.badge > 0 && <span className="nav-count tabular">{item.badge}</span>}
              <span>{item.shortLabel || item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
