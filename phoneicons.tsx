const S = {
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.9,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};
export const IBack = () => (
  <svg {...S}>
    <path d="M15 5l-7 7 7 7" />
  </svg>
);
export const IUndo = () => (
  <svg {...S}>
    <path d="M9 14L4 9l5-5" />
    <path d="M4 9h10a6 6 0 010 12h-3" />
  </svg>
);
export const IShare = () => (
  <svg {...S}>
    <path d="M12 15V3" />
    <path d="M8 7l4-4 4 4" />
    <path d="M6 11H5a1 1 0 00-1 1v8a1 1 0 001 1h14a1 1 0 001-1v-8a1 1 0 00-1-1h-1" />
  </svg>
);
export const IDots = () => (
  <svg {...S}>
    <circle cx="5" cy="12" r="1.2" fill="currentColor" />
    <circle cx="12" cy="12" r="1.2" fill="currentColor" />
    <circle cx="19" cy="12" r="1.2" fill="currentColor" />
  </svg>
);
export const IStack = () => (
  <svg {...S}>
    <rect x="6" y="7" width="12" height="14" rx="2.5" />
    <path d="M8.5 4h7" />
    <path d="M10 1.5h4" />
  </svg>
);
export const ITempl = () => (
  <svg {...S}>
    <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
    <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
    <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
    <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" />
  </svg>
);
export const ICal = () => (
  <svg {...S}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </svg>
);
export const IClip = () => (
  <svg {...S}>
    <path d="M20 11.5l-8 8a5 5 0 01-7-7l9-9a3.3 3.3 0 014.7 4.7l-9 9a1.7 1.7 0 01-2.4-2.4l8-8" />
  </svg>
);
export const ICompose = () => (
  <svg {...S}>
    <path d="M12 4H6a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2v-6" />
    <path d="M18.4 2.6a2 2 0 112.8 2.8L12 14.6 8 15.6l1-4z" />
  </svg>
);
export const IDup = () => (
  <svg {...S}>
    <rect x="8" y="8" width="12" height="12" rx="2.5" />
    <path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2" />
  </svg>
);
export const ITrash = () => (
  <svg {...S}>
    <path d="M4 7h16M10 11v6M14 11v6" />
    <path d="M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4h6v3" />
  </svg>
);
export const IPen = () => (
  <svg {...S}>
    <path d="M4 20l1-4L17 4a2.1 2.1 0 013 3L8 19z" />
  </svg>
);

export const IReload = () => (
  <svg {...S}>
    <path d="M20 12a8 8 0 1 1-2.6-5.9" />
    <path d="M20 4v5h-5" />
  </svg>
);
