/** Small inline icons, so every label has a picture next to it and nothing is downloaded. */
import type { FieldKey } from "@/lib/types";

type IconProps = { className?: string };

const base = (className?: string) => ({
  className: className ?? "h-6 w-6",
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
});

export const MicIcon = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <rect x="9" y="2.5" width="6" height="11.5" rx="3" />
    <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5M8.5 21.5h7" />
  </svg>
);

export const StopIcon = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" stroke="none" />
  </svg>
);

export const CheckIcon = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d="M4.5 12.5l5 5L19.5 7" />
  </svg>
);

export const CloseIcon = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

export const SpeakerIcon = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
  </svg>
);

export const AlertIcon = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d="M12 3.5l9.5 16.5h-19L12 3.5zM12 10v4.5M12 17.2v.3" />
  </svg>
);

export const BackIcon = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d="M14.5 5.5L8 12l6.5 6.5" />
  </svg>
);

export const RegisterIcon = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d="M6 3.5h10.5a1.5 1.5 0 0 1 1.5 1.5v15.5H7.5A1.5 1.5 0 0 1 6 19V3.5zM9.5 8h5M9.5 11.5h5M9.5 15h3" />
  </svg>
);

export const NurseIcon = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <circle cx="12" cy="8" r="3.5" />
    <path d="M5 20.5c.6-3.6 3.4-5.5 7-5.5s6.4 1.9 7 5.5M12 16.5v3M10.5 18h3" />
  </svg>
);

export const DownloadIcon = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 19.5h14" />
  </svg>
);

export const PrintIcon = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d="M7 8.5V4h10v4.5M7 17H5a1.5 1.5 0 0 1-1.5-1.5v-5A1.5 1.5 0 0 1 5 9h14a1.5 1.5 0 0 1 1.5 1.5v5A1.5 1.5 0 0 1 19 17h-2M7 14h10v6H7v-6z" />
  </svg>
);

const FIELD_PATHS: Record<FieldKey, React.ReactNode> = {
  // calendar
  months: <path d="M5 6.5h14a1.5 1.5 0 0 1 1.5 1.5v10.5a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5V8A1.5 1.5 0 0 1 5 6.5zM3.5 11h17M8 4v4M16 4v4" />,
  // heart with a pulse line
  bp: <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.500 15.4 12 20 12 20zM7 12.5h2.5l1.5-2.5 2 4.5 1.3-2H17" />,
  // weighing scale
  weight: <path d="M5.5 4.5h13a1.5 1.5 0 0 1 1.5 1.5v12.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5V6a1.5 1.5 0 0 1 1.5-1.5zM8 9a4.5 4.5 0 0 1 8 0M12 9l1.5-2" />,
  // drop of blood
  hb: <path d="M12 3.5s6 6.4 6 10.6a6 6 0 0 1-12 0c0-4.2 6-10.6 6-10.600zM9.5 14.500a2.6 2.6 0 0 0 2.5 2.500" />,
  // tablet
  iron: <path d="M8.2 20.300a4.6 4.6 0 0 1-6.500-6.500l6-6a4.600 4.600 0 0 1 6.500 6.500l-6 6zM5 11l6.500 6.500M17.500 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z" />,
  // syringe
  td: <path d="M17 3.5l3.5 3.500M18.800 5.200l-3.300 3.300M13 6.500l4.500 4.500-8 8H5v-4.500l8-8zM3.500 20.500L5 19M9.500 10l2 2M7.500 12l2 2" />,
  danger: <path d="M12 3.5l9.500 16.500h-19L12 3.500zM12 10v4.500M12 17.200v.300" />,
  // calendar with an arrow
  nextVisit: <path d="M5 6.500h14a1.500 1.500 0 0 1 1.500 1.500v10.500A1.500 1.500 0 0 1 19 20H5a1.500 1.500 0 0 1-1.500-1.500V8A1.500 1.500 0 0 1 5 6.500zM8 4v4M16 4v4M8.500 14h7M13 11.500l2.500 2.500-2.500 2.500" />,
};

export const FieldIcon = ({ field, className }: IconProps & { field: FieldKey }) => <svg {...base(className)}>{FIELD_PATHS[field]}</svg>;
