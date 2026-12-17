import type { ReactNode, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

function make(paths: ReactNode) {
  return function Icon(props: IconProps) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
        {paths}
      </svg>
    );
  };
}

export const SearchIcon = make(<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>);
export const PlusIcon = make(<path d="M12 5v14M5 12h14" />);
export const TrashIcon = make(<path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14" />);
export const TagIcon = make(<><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z" /><circle cx="7.5" cy="7.5" r="1.2" /></>);
export const GlobeIcon = make(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" /></>);
export const VideoIcon = make(<><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m10 9 5 3-5 3Z" /></>);
export const RepoIcon = make(<path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14" />);
export const NoteIcon = make(<><path d="M6 3h9l4 4v14H6Z" /><path d="M9 12h7M9 16h7" /></>);
export const ArticleIcon = make(<><path d="M5 4h14v16H5Z" /><path d="M8 8h8M8 12h8M8 16h5" /></>);
export const HighlightIcon = make(<path d="m4 20 4-1 11-11-3-3L5 16Zm9-14 3 3" />);
export const AllIcon = make(<><rect x="3" y="4" width="18" height="6" rx="1.5" /><rect x="3" y="14" width="18" height="6" rx="1.5" /></>);
export const SettingsIcon = make(<><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" /></>);
export const LogoutIcon = make(<path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9" />);
export const XIcon = make(<path d="M6 6l12 12M18 6 6 18" />);
export const CheckIcon = make(<path d="m5 12 5 5 9-10" />);
export const AlertIcon = make(<><path d="M12 3 2 20h20Z" /><path d="M12 10v4M12 17h.01" /></>);
export const MenuIcon = make(<path d="M4 7h16M4 12h16M4 17h16" />);
export const ExternalIcon = make(<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" />);
export const EditIcon = make(<path d="M4 20h4L19 9l-4-4L4 16Zm9-13 4 4" />);

export function LogoMark(props: IconProps) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" {...props}>
      <rect x="4" y="8" width="24" height="4" rx="2" fill="#f0d36b" />
      <rect x="4" y="14" width="17" height="4" rx="2" fill="currentColor" />
      <rect x="4" y="20" width="21" height="4" rx="2" fill="currentColor" />
    </svg>
  );
}
