import { IconCareCross, IconUserSwitch } from "./Icons";

export default function Navbar({ user, onLogout }) {
  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="brand-mark">
          <IconCareCross size={22} />
        </div>
        <div style={{ minWidth: 0 }}>
          <p className="topbar-title">The Care Circle</p>
          <p className="topbar-sub">
            {user.name} · {user.roleLabel}
          </p>
        </div>
      </div>

      <button type="button" className="btn-outline-sm" onClick={onLogout}>
        <IconUserSwitch size={16} />
        <span>Change</span>
      </button>
    </header>
  );
}
