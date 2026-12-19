/* Clean, uniform stroke SVG icons (no emojis, identical across web & Android) */

function IconBase({ children, size = 22, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  );
}

export function IconCareCross({ size = 22 }) {
  return (
    <IconBase size={size}>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
      <circle cx="12" cy="12" r="9.5" strokeWidth="1.8" />
    </IconBase>
  );
}

export function IconHome({ size = 22 }) {
  return (
    <IconBase size={size}>
      <path d="M3 10.5L12 3l9 7.5" />
      <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
      <path d="M9.5 21v-6h5v6" />
    </IconBase>
  );
}

export function IconHelp({ size = 22 }) {
  return (
    <IconBase size={size}>
      <path d="M21 11.5a8.5 8.5 0 0 1-12.3 7.6L3 21l1.9-5.7A8.5 8.5 0 1 1 21 11.5z" />
      <path d="M12 8.5v4" />
      <path d="M12 15.5h.01" />
    </IconBase>
  );
}

export function IconMedical({ size = 22 }) {
  return (
    <IconBase size={size}>
      <rect x="4" y="4" width="16" height="17" rx="2" />
      <path d="M9 4V2.5h6V4" />
      <path d="M12 9.5v6" />
      <path d="M9 12.5h6" />
    </IconBase>
  );
}

export function IconPeople({ size = 22 }) {
  return (
    <IconBase size={size}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 19.5c0-3.2 2.9-5.5 6.5-5.5s6.5 2.3 6.5 5.5" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M16.5 14c2.8.3 5 2.2 5 5.5" />
    </IconBase>
  );
}

export function IconChevronRight({ size = 20 }) {
  return (
    <IconBase size={size}>
      <path d="M9 6l6 6-6 6" />
    </IconBase>
  );
}

export function IconPhone({ size = 18 }) {
  return (
    <IconBase size={size}>
      <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2z" />
    </IconBase>
  );
}

export function IconMic({ size = 20 }) {
  return (
    <IconBase size={size}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <path d="M12 18v3" />
      <path d="M8.5 21h7" />
    </IconBase>
  );
}

export function IconCheck({ size = 18 }) {
  return (
    <IconBase size={size}>
      <path d="M20 6L9 17l-5-5" />
    </IconBase>
  );
}

export function IconAlert({ size = 20 }) {
  return (
    <IconBase size={size}>
      <path d="M12 3L2.5 19.5h19L12 3z" />
      <path d="M12 9.5v4.5" />
      <path d="M12 16.8h.01" />
    </IconBase>
  );
}

export function IconShield({ size = 18 }) {
  return (
    <IconBase size={size}>
      <path d="M12 3l7.5 3v6c0 4.6-3.2 8.2-7.5 9.5C7.7 20.2 4.5 16.6 4.5 12V6L12 3z" />
      <path d="M9 12l2 2 4-4" />
    </IconBase>
  );
}

export function IconCar({ size = 20 }) {
  return (
    <IconBase size={size}>
      <path d="M5 16l1.5-6h11L19 16" />
      <rect x="3.5" y="13" width="17" height="5" rx="1.5" />
      <circle cx="7.5" cy="18.5" r="1.5" />
      <circle cx="16.5" cy="18.5" r="1.5" />
    </IconBase>
  );
}

export function IconPill({ size = 20 }) {
  return (
    <IconBase size={size}>
      <path d="M10.5 20.5L3.5 13.5a4.95 4.95 0 0 1 7-7l7 7a4.95 4.95 0 0 1-7 7z" />
      <path d="M8.5 8.5l7 7" />
    </IconBase>
  );
}

export function IconBag({ size = 20 }) {
  return (
    <IconBase size={size}>
      <path d="M6 8h12l1 12H5L6 8z" />
      <path d="M9 8V6a3 3 0 0 1 6 0v2" />
    </IconBase>
  );
}

export function IconClock({ size = 18 }) {
  return (
    <IconBase size={size}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" />
    </IconBase>
  );
}

export function IconPlus({ size = 18 }) {
  return (
    <IconBase size={size}>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </IconBase>
  );
}

export function IconUserSwitch({ size = 16 }) {
  return (
    <IconBase size={size}>
      <path d="M16 3l4 4-4 4" />
      <path d="M20 7H8" />
      <path d="M8 21l-4-4 4-4" />
      <path d="M4 17h12" />
    </IconBase>
  );
}

export function IconStore({ size = 20 }) {
  return (
    <IconBase size={size}>
      <path d="M4 9.5L5.5 4h13L20 9.5" />
      <path d="M4 9.5a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0" />
      <path d="M5.5 12v8h13v-8" />
      <path d="M10 20v-4.5h4V20" />
    </IconBase>
  );
}

export function IconTruck({ size = 20 }) {
  return (
    <IconBase size={size}>
      <path d="M2.5 6.5h11v9.5h-11z" />
      <path d="M13.5 9.5h4l3 3.2V16h-7V9.5z" />
      <circle cx="7" cy="17.5" r="2" />
      <circle cx="17.5" cy="17.5" r="2" />
    </IconBase>
  );
}

export function IconArrowLeft({ size = 18 }) {
  return (
    <IconBase size={size}>
      <path d="M19 12H5" />
      <path d="M11 6l-6 6 6 6" />
    </IconBase>
  );
}

