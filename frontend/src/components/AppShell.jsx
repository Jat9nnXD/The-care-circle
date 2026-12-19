import { useState } from "react";
import { IconCareCross, IconRefresh, IconUserSwitch } from "./Icons";
import { PROFILES } from "../data/mockData";

export default function AppShell({
  user,
  navItems,
  activeTab,
  onTabChange,
  onSwitchUser,
  onLogout,
  apiOnline,
  refreshing,
  onRefresh,
  children,
}) {
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const currentTab = navItems.find((item) => item.id === activeTab) || navItems[0];

  return (
    <div className="workspace-shell">
      {/* Desktop Sidebar */}
      <aside className="sidebar" aria-label="Primary navigation">
        <div className="sidebar-brand">
          <div className="brand-mark">
            <IconCareCross size={20} />
          </div>
          <div>
            <p className="sidebar-brand-title">The Care Circle</p>
            <p className="sidebar-brand-sub">{user.roleLabel} View</p>
          </div>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                className={`side-nav-btn ${isActive ? "active" : ""}`}
                onClick={() => onTabChange(item.id)}
              >
                <Icon size={19} />
                <span>{item.label}</span>
                {item.badge > 0 && (
                  <span className={`side-nav-badge tabular ${item.badgeAlert ? "alert" : ""}`}>
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Quick 1-click role switcher for effortless coordination & hackathon demo */}
        <div className="sidebar-section">
          <p className="sidebar-mini-label">Switch Role</p>
          <div className="role-switch-list">
            {PROFILES.map((profile) => {
              const isCurrent = profile.id === user.id;
              return (
                <button
                  key={profile.id}
                  type="button"
                  className={`role-switch-btn ${isCurrent ? "active" : ""}`}
                  onClick={() => onSwitchUser(profile)}
                >
                  <span className="mini-avatar">{profile.initials}</span>
                  <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {profile.name} · {profile.roleLabel.split(" ")[0]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <button type="button" className="btn-outline-sm" onClick={onLogout} style={{ justifyContent: "center" }}>
          <IconUserSwitch size={15} />
          <span>Sign Out Screen</span>
        </button>
      </aside>

      {/* Main Column */}
      <div className="workspace-main">
        <header className="workspace-topbar">
          <div className="topbar-left">
            <div className="brand-mark mobile-brand-mark" style={{ width: 34, height: 34 }}>
              <IconCareCross size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <p className="topbar-title">{currentTab?.title || currentTab?.label}</p>
              <p className="topbar-sub">
                {user.name} · {user.roleLabel}
              </p>
            </div>
          </div>

          <div className="topbar-right">
            <span
              className={`status-dot-pill ${apiOnline ? "" : "offline"}`}
              title={apiOnline ? "Connected to FastAPI backend" : "Backend offline — using local demo mode"}
            >
              <span className="status-dot" />
              <span>{apiOnline ? "Live API" : "Local Demo"}</span>
            </span>

            <button
              type="button"
              className="btn-outline-sm"
              onClick={onRefresh}
              disabled={refreshing}
              aria-label="Refresh data"
            >
              <IconRefresh size={15} />
              <span>{refreshing ? "Syncing..." : "Refresh"}</span>
            </button>

            <button
              type="button"
              className="btn-outline-sm mobile-role-select"
              onClick={() => setShowMobileMenu((prev) => !prev)}
            >
              <IconUserSwitch size={15} />
              <span>Role</span>
            </button>
          </div>
        </header>

        {/* Mobile inline role switcher */}
        {showMobileMenu && (
          <div
            className="panel notice-enter"
            style={{ margin: "10px 16px 0", padding: 12, display: "flex", flexDirection: "column", gap: 6 }}
          >
            <p className="sidebar-mini-label">Switch Active Profile</p>
            {PROFILES.map((profile) => (
              <button
                key={profile.id}
                type="button"
                className={`role-switch-btn ${profile.id === user.id ? "active" : ""}`}
                onClick={() => {
                  onSwitchUser(profile);
                  setShowMobileMenu(false);
                }}
              >
                <span className="mini-avatar">{profile.initials}</span>
                <span>
                  {profile.name} — {profile.roleLabel}
                </span>
              </button>
            ))}
          </div>
        )}

        <main key={`${user.id}-${activeTab}`} className="workspace-body view-enter">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="bottom-nav" aria-label="Mobile navigation">
        {navItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const isActive = item.id === activeTab;
          return (
            <button
              key={item.id}
              type="button"
              className={`bottom-nav-btn ${isActive ? "active" : ""}`}
              onClick={() => onTabChange(item.id)}
            >
              <Icon size={20} />
              {item.badge > 0 && <span className="nav-count tabular">{item.badge}</span>}
              <span>{item.shortLabel || item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
