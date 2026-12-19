/* Uniform stroke SVG icon set — zero emojis, crisp on web & Android */

function IconBase({ children, size = 20, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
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
      <circle cx="12" cy="12" r="9.5" strokeWidth="1.7" />
    </IconBase>
  );
}

export function IconHome({ size = 20 }) {
  return (
    <IconBase size={size}>
      <path d="M3 10.5L12 3l9 7.5" />
      <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
      <path d="M9.5 21v-6h5v6" />
    </IconBase>
  );
}

export function IconHelp({ size = 20 }) {
  return (
    <IconBase size={size}>
      <path d="M21 11.5a8.5 8.5 0 0 1-12.3 7.6L3 21l1.9-5.7A8.5 8.5 0 1 1 21 11.5z" />
      <path d="M12 8.5v4" />
      <path d="M12 15.5h.01" />
    </IconBase>
  );
}

export function IconMedical({ size = 20 }) {
  return (
    <IconBase size={size}>
      <rect x="4" y="4" width="16" height="17" rx="2" />
      <path d="M9 4V2.5h6V4" />
      <path d="M12 9.5v6" />
      <path d="M9 12.5h6" />
    </IconBase>
  );
}

export function IconPeople({ size = 20 }) {
  return (
    <IconBase size={size}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 19.5c0-3.2 2.9-5.5 6.5-5.5s6.5 2.3 6.5 5.5" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M16.5 14c2.8.3 5 2.2 5 5.5" />
    </IconBase>
  );
}

export function IconChevronRight({ size = 18 }) {
  return (
    <IconBase size={size}>
      <path d="M9 6l6 6-6 6" />
    </IconBase>
  );
}

export function IconChevronDown({ size = 18 }) {
  return (
    <IconBase size={size}>
      <path d="M6 9l6 6 6-6" />
    </IconBase>
  );
}

export function IconChevronUp({ size = 18 }) {
  return (
    <IconBase size={size}>
      <path d="M6 15l6-6 6 6" />
    </IconBase>
  );
}

export function IconPhone({ size = 17 }) {
  return (
    <IconBase size={size}>
      <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2z" />
    </IconBase>
  );
}

export function IconMic({ size = 18 }) {
  return (
    <IconBase size={size}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <path d="M12 18v3" />
      <path d="M8.5 21h7" />
    </IconBase>
  );
}

export function IconVolume({ size = 18 }) {
  return (
    <IconBase size={size}>
      <path d="M11 5L6 9H3v6h3l5 4V5z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M18.5 5.5a9 9 0 0 1 0 13" />
    </IconBase>
  );
}

export function IconCheck({ size = 17 }) {
  return (
    <IconBase size={size}>
      <path d="M20 6L9 17l-5-5" />
    </IconBase>
  );
}

export function IconCheckAll({ size = 17 }) {
  return (
    <IconBase size={size}>
      <path d="M2 12l5 5L17 7" />
      <path d="M11 16l1 1 10-10" />
    </IconBase>
  );
}

export function IconAlert({ size = 18 }) {
  return (
    <IconBase size={size}>
      <path d="M12 3L2.5 19.5h19L12 3z" />
      <path d="M12 9.5v4.5" />
      <path d="M12 16.8h.01" />
    </IconBase>
  );
}

export function IconShield({ size = 17 }) {
  return (
    <IconBase size={size}>
      <path d="M12 3l7.5 3v6c0 4.6-3.2 8.2-7.5 9.5C7.7 20.2 4.5 16.6 4.5 12V6L12 3z" />
      <path d="M9 12l2 2 4-4" />
    </IconBase>
  );
}

export function IconCar({ size = 18 }) {
  return (
    <IconBase size={size}>
      <path d="M5 16l1.5-6h11L19 16" />
      <rect x="3.5" y="13" width="17" height="5" rx="1.5" />
      <circle cx="7.5" cy="18.5" r="1.5" />
      <circle cx="16.5" cy="18.5" r="1.5" />
    </IconBase>
  );
}

export function IconPill({ size = 18 }) {
  return (
    <IconBase size={size}>
      <path d="M10.5 20.5L3.5 13.5a4.95 4.95 0 0 1 7-7l7 7a4.95 4.95 0 0 1-7 7z" />
      <path d="M8.5 8.5l7 7" />
    </IconBase>
  );
}

export function IconBag({ size = 18 }) {
  return (
    <IconBase size={size}>
      <path d="M6 8h12l1 12H5L6 8z" />
      <path d="M9 8V6a3 3 0 0 1 6 0v2" />
    </IconBase>
  );
}

export function IconClock({ size = 17 }) {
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

export function IconStore({ size = 19 }) {
  return (
    <IconBase size={size}>
      <path d="M3 9l1.5-5h15L21 9" />
      <path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" />
      <path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8" />
      <path d="M10 21v-5h4v5" />
    </IconBase>
  );
}

export function IconTruck({ size = 18 }) {
  return (
    <IconBase size={size}>
      <rect x="2" y="6" width="13" height="10" rx="1" />
      <path d="M15 9h4l3 3.5V16h-7V9z" />
      <circle cx="6.5" cy="17.5" r="1.8" />
      <circle cx="18" cy="17.5" r="1.8" />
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

export function IconBell({ size = 19 }) {
  return (
    <IconBase size={size}>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M13.7 21a2 2 0 0 1-3.4 0" />
    </IconBase>
  );
}

export function IconRefresh({ size = 16 }) {
  return (
    <IconBase size={size}>
      <path d="M21 12a9 9 0 1 1-2.6-6.3L21 8" />
      <path d="M21 3v5h-5" />
    </IconBase>
  );
}

export function IconTrash({ size = 16 }) {
  return (
    <IconBase size={size}>
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M6 6l1 14h10l1-14" />
    </IconBase>
  );
}

export function IconSend({ size = 17 }) {
  return (
    <IconBase size={size}>
      <path d="M22 2L11 13" />
      <path d="M22 2l-7 20-4-9-9-4 20-7z" />
    </IconBase>
  );
}

export function IconClipboard({ size = 20 }) {
  return (
    <IconBase size={size}>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4V2.5h6V4" />
      <path d="M9 10h6" />
      <path d="M9 14h6" />
      <path d="M9 18h4" />
    </IconBase>
  );
}

export function IconX({ size = 16 }) {
  return (
    <IconBase size={size}>
      <path d="M18 6L6 18" />
      <path d="M6 6l12 12" />
    </IconBase>
  );
}

export function IconSearch({ size = 16 }) {
  return (
    <IconBase size={size}>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </IconBase>
  );
}

export function IconActivity({ size = 18 }) {
  return (
    <IconBase size={size}>
      <path d="M3 12h4l2.5-7 5 14 2.5-7H21" />
    </IconBase>
  );
}

export function IconLogOut({ size = 16 }) {
  return (
    <IconBase size={size}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </IconBase>
  );
}

export function IconWifiOff({ size = 15 }) {
  return (
    <IconBase size={size}>
      <path d="M2 2l20 20" />
      <path d="M8.5 16.5a5 5 0 0 1 7 0" />
      <path d="M5 12.8a10 10 0 0 1 5.1-2.5" />
      <path d="M14.5 10.6a10 10 0 0 1 4.5 2.2" />
      <path d="M2 8.8a15 15 0 0 1 4.2-2.6" />
      <path d="M10.7 5.1A15 15 0 0 1 22 8.8" />
      <path d="M12 20h.01" />
    </IconBase>
  );
}

export function IconSliders({ size = 16 }) {
  return (
    <IconBase size={size}>
      <path d="M4 21v-7" />
      <path d="M4 10V3" />
      <path d="M12 21v-9" />
      <path d="M12 8V3" />
      <path d="M20 21v-5" />
      <path d="M20 12V3" />
      <path d="M1 14h6" />
      <path d="M9 8h6" />
      <path d="M17 16h6" />
    </IconBase>
  );
}

export function IconCalendar({ size = 16 }) {
  return (
    <IconBase size={size}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4" />
      <path d="M8 3v4" />
      <path d="M3 10h18" />
    </IconBase>
  );
}

export function IconUser({ size = 18 }) {
  return (
    <IconBase size={size}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20c0-3.8 3.4-6.5 7.5-6.5s7.5 2.7 7.5 6.5" />
    </IconBase>
  );
}

export function IconHeart({ size = 18 }) {
  return (
    <IconBase size={size}>
      <path d="M12 20.5s-7.5-4.7-9.2-9.2C1.6 8 3.6 4.5 7 4.5c2 0 3.7 1.1 5 2.8 1.3-1.7 3-2.8 5-2.8 3.4 0 5.4 3.5 4.2 6.8-1.7 4.5-9.2 9.2-9.2 9.2z" />
    </IconBase>
  );
}

export function IconSparkles({ size = 18 }) {
  return (
    <IconBase size={size}>
      <path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6L12 3z" />
      <path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z" />
    </IconBase>
  );
}

export function IconMapPin({ size = 16 }) {
  return (
    <IconBase size={size}>
      <path d="M12 21s-6.5-5.8-6.5-11a6.5 6.5 0 1 1 13 0c0 5.2-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.2" />
    </IconBase>
  );
}

export function IconEdit({ size = 16 }) {
  return (
    <IconBase size={size}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
    </IconBase>
  );
}

export function IconMenu({ size = 22 }) {
  return (
    <IconBase size={size}>
      <path d="M4 7h16" />
      <path d="M4 12h16" />
      <path d="M4 17h12" />
    </IconBase>
  );
}

export function IconSmile({ size = 28 }) {
  return (
    <IconBase size={size}>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M8.5 14.5c1 1.6 2.3 2.4 3.5 2.4s2.5-.8 3.5-2.4" />
      <circle cx="9" cy="10" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="15" cy="10" r="0.8" fill="currentColor" stroke="none" />
    </IconBase>
  );
}

export function IconBook({ size = 22 }) {
  return (
    <IconBase size={size}>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    </IconBase>
  );
}

export function IconHandHeart({ size = 22 }) {
  return (
    <IconBase size={size}>
      <path d="M12 12.5s-3.5-2.2-3.5-4.5a2.1 2.1 0 0 1 3.5-1.5 2.1 2.1 0 0 1 3.5 1.5c0 2.3-3.5 4.5-3.5 4.5z" />
      <path d="M3 16l3.5-1h5c1.5 0 2.5.8 3.2 1.8l1-.3c1.3-.4 2.5.2 2.8 1.2l-6.8 2.6a4 4 0 0 1-2.8 0L3 18.5" />
    </IconBase>
  );
}

export function IconFileText({ size = 22 }) {
  return (
    <IconBase size={size}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h8" />
      <path d="M8 17h5" />
    </IconBase>
  );
}
