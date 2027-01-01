import type { ReactNode } from 'react';

const icon = (children: ReactNode) => () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

export const SettingsIcon = icon(
  <>
    <path d="M4 7h9M19 7h1M4 17h1M11 17h9" />
    <circle cx="16" cy="7" r="3" />
    <circle cx="8" cy="17" r="3" />
  </>,
);
export const HistoryIcon = icon(<path d="M3.500 12a8.500 8.500 0 1 0 2.500-6L3.500 8.500M3.500 4v4.500H8M12 7.500V12l3 2" />);
export const CloseIcon = icon(<path d="M6 6l12 12M18 6L6 18" />);
export const SunIcon = icon(
  <>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400" />
  </>,
);
export const MoonIcon = icon(<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z" />);
const MIC = (
  <>
    <rect x="9" y="2.500" width="6" height="11.500" rx="3" />
    <path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3.500" />
  </>
);
export const MicIcon = icon(MIC);
export const MicOffIcon = icon(
  <>
    {MIC}
    <path d="M4 3l16 18" />
  </>,
);
export const ChevronIcon = icon(<path d="M9 5l7 7-7 7" />);
export const WarningIcon = icon(<path d="M12 4L2.500 20h19zM12 10v4.500M12 17.300v.01" />);
