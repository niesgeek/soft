export function FeaturedTypeIcon({ slug }: { slug: string }) {
  switch (slug) {
    case "system":
      return (
        <svg viewBox="0 0 48 48" width="44" height="44" stroke="#263e35" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="7" y="8" width="34" height="24" rx="4" fill="#ffefcc" />
          <path fill="#74b596" d="M12 13h10v8H12zm14 0h10v8H26z" />
          <path fill="#ee835c" d="M12 24h10v4H12z" />
          <path fill="#ffd36c" d="M26 24h10v4H26z" />
          <path d="M19 32l-2 7h14l-2-7M14 39h20" fill="#d9e4dd" />
        </svg>
      );
    case "security":
      return (
        <svg viewBox="0 0 48 48" width="44" height="44" stroke="#263e35" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path fill="#74b596" d="M24 5 9 11v12c0 10 6.5 16.5 15 20 8.5-3.5 15-10 15-20V11Z" />
          <path fill="#fff8df" d="M24 10 14 14v8c0 6.5 4.2 11 10 13.5 5.8-2.5 10-7 10-13.5v-8Z" />
          <path d="m18.5 23.5 4 4 7.5-8.5" fill="none" strokeWidth="2.8" />
        </svg>
      );
    case "browser":
      return (
        <svg viewBox="0 0 48 48" width="44" height="44" stroke="#263e35" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <g transform="rotate(-18 24 24)">
            <circle cx="24" cy="24" r="15.5" fill="#73cdbd" />
            <path d="M10 18q8 4 28 0M12 31q12 4 24 0" fill="none" opacity=".6" />
            <path fill="#ffe48c" d="M9 20C-4 21 0 30 24 30s28-9 15-10q7 5-15 5T9 20Z" />
          </g>
          <path d="M39 4v6m-3-3h6M6 12v4m-2-2h4" />
        </svg>
      );
    case "office":
      return (
        <svg viewBox="0 0 48 48" width="44" height="44" stroke="#263e35" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <g transform="rotate(-8 22 24)">
            <rect x="9" y="5" width="27" height="36" rx="4" fill="#7bbfde" />
            <path fill="#fff8df" d="M13 35h23v6H13q-6-3 0-6Z" />
            <path d="M15 5v29M21 13h10M21 19h7" />
          </g>
          <path d="m29 31 9-18 5 3-10 18-6 4Z" fill="#ffd36c" />
          <path d="m29 31 4 3m3-17 5 3" />
        </svg>
      );
    case "dev":
      return (
        <svg viewBox="0 0 48 48" width="44" height="44" stroke="#263e35" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="6" y="9" width="36" height="30" rx="5" fill="#b0a2ed" />
          <path fill="#fff8df" d="M6 17h36v17a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5Z" />
          <circle cx="12" cy="13" r="1.4" fill="#ee835c" />
          <circle cx="17.5" cy="13" r="1.4" fill="#ffd36c" />
          <circle cx="23" cy="13" r="1.4" fill="#74b596" />
          <path d="m17 24-4.5 4 4.5 4M31 24l4.5 4-4.5 4M26 22l-4 12" fill="none" strokeWidth="2.4" />
        </svg>
      );
    case "tools":
    default:
      return (
        <svg viewBox="0 0 48 48" width="44" height="44" stroke="#263e35" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M16 17V9q0-3 3-3h10q3 0 3 3v8" fill="none" strokeWidth="3" />
          <rect x="4" y="14" width="40" height="26" rx="5" fill="#ffc15b" />
          <path d="M4 24q19 6 40 0" fill="none" />
          <rect x="11" y="23" width="5" height="9" rx="1.5" fill="#fff" />
          <rect x="32" y="23" width="5" height="9" rx="1.5" fill="#fff" />
        </svg>
      );
  }
}
