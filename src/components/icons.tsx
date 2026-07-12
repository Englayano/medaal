interface P {
  size?: number;
  strokeWidth?: number;
}

const base = (size = 22, sw = 1.8) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: sw,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
});

export const IcHome = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M3 10.5 12 3l9 7.5" />
    <path d="M5 9.5V21h5v-6h4v6h5V9.5" />
  </svg>
);

export const IcDumbbell = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M6.5 6.5v11M17.5 6.5v11" />
    <rect x="2.5" y="9" width="4" height="6" rx="1.2" />
    <rect x="17.5" y="9" width="4" height="6" rx="1.2" />
    <path d="M6.5 12h11" />
  </svg>
);

export const IcMeal = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M7 3v7a2 2 0 0 1-2 2v9M5 3v4M9 3v4" />
    <path d="M16 3c-2 0-3 2.5-3 5.5 0 2.5 1 3.5 2 4V21" />
    <path d="M16 3c2 0 3 2.5 3 5.5 0 2.5-1 3.5-2 4" />
  </svg>
);

export const IcScale = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}>
    <rect x="3" y="3" width="18" height="18" rx="5" />
    <path d="M12 3a9.5 9.5 0 0 1 6.5 3.2L16 9a5.5 5.5 0 0 0-8 0L5.5 6.2A9.5 9.5 0 0 1 12 3Z" />
    <path d="m12 12 2-2.5" />
  </svg>
);

export const IcChart = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M4 4v16h16" />
    <path d="M8 16v-5M13 16V8M18 16v-8" />
  </svg>
);

export const IcUser = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4.5 21c1-4 4-6 7.5-6s6.5 2 7.5 6" />
  </svg>
);

export const IcPlus = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth ?? 2.2)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const IcSearch = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

export const IcStar = ({ size, filled }: P & { filled?: boolean }) => (
  <svg {...base(size)} fill={filled ? "currentColor" : "none"}>
    <path d="m12 3 2.7 5.6 6.3.8-4.6 4.3 1.2 6.1L12 16.9 6.4 19.8l1.2-6.1L3 9.4l6.3-.8L12 3Z" />
  </svg>
);

/** Chevron pointing "back" — flips with direction automatically via CSS in parent. */
export const IcChevron = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth ?? 2)} style={{ transform: "var(--chev, none)" }}>
    <path d="m9 5 7 7-7 7" />
  </svg>
);

export const IcCalendar = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}>
    <rect x="3.5" y="5" width="17" height="16" rx="3" />
    <path d="M8 3v4M16 3v4M3.5 10h17" />
  </svg>
);

export const IcFlame = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M12 21c3.9 0 6.5-2.5 6.5-6 0-2.6-1.7-4.6-3-6.3C14.3 7.2 13 5.5 13 3c-3 1.5-4 4.5-3.5 7C8 9.5 7.5 8.5 7.5 7 6 8.8 5.5 11.5 5.5 15c0 3.5 2.6 6 6.5 6Z" />
  </svg>
);

export const IcCheck = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth ?? 2.6)}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);

export const IcTrash = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M4 7h16M9 7V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v2M6.5 7l.8 12a2 2 0 0 0 2 1.9h5.4a2 2 0 0 0 2-1.9l.8-12" />
  </svg>
);

export const IcEdit = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3Z" />
    <path d="m14 7 3 3" />
  </svg>
);

export const IcImport = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M12 4v10m0 0 4-4m-4 4-4-4" />
    <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
  </svg>
);

export const IcExport = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M12 14V4m0 0L8 8m4-4 4 4" />
    <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
  </svg>
);

export const IcX = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth ?? 2.2)}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

export const IcTrophy = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M8 4h8v6a4 4 0 0 1-8 0V4Z" />
    <path d="M8 5H4.5v1.5A3.5 3.5 0 0 0 8 10M16 5h3.5v1.5A3.5 3.5 0 0 1 16 10" />
    <path d="M12 14v4m-4 3h8m-6.5-3h5" />
  </svg>
);

export const IcTimer = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}>
    <circle cx="12" cy="13" r="8" />
    <path d="M12 9v4l2.5 2.5M10 2.5h4" />
  </svg>
);

export const IcMoon = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" />
  </svg>
);

export const IcSun = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}>
    <circle cx="12" cy="12" r="4.5" />
    <path d="M12 2.5V5M12 19v2.5M2.5 12H5m14 0h2.5M5.3 5.3 7 7m10 10 1.7 1.7M18.7 5.3 17 7M7 17l-1.7 1.7" />
  </svg>
);

export const IcBody = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}>
    <circle cx="12" cy="5" r="2.5" />
    <path d="M5 10c2.3 1 4.6 1.5 7 1.5S16.7 11 19 10" />
    <path d="M12 11.5V15m0 0-2.5 6.5M12 15l2.5 6.5" />
    <path d="M12 7.5v4" />
  </svg>
);

export const IcNote = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}>
    <rect x="4.5" y="3.5" width="15" height="17" rx="3" />
    <path d="M8.5 8.5h7m-7 4h7m-7 4h4" />
  </svg>
);
